import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { invalidateProductCache } from '../utils/productCache.js';
import {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
} from '../utils/pagination.js';

const VALID_STATUSES = ['Pending', 'Processing', 'Completed', 'Cancelled'];
const PAYMENT_METHOD_MAP = {
  cod: 'COD',
  bank: 'Bank',
};
const MAX_ORDER_CODE_ATTEMPTS = 5;

const generateUniqueOrderCode = async () => {
  for (let attempt = 0; attempt < MAX_ORDER_CODE_ATTEMPTS; attempt += 1) {
    const candidate = `GG${crypto.randomInt(100000, 1000000)}`;
    const exists = await Order.exists({ orderCode: candidate });
    if (!exists) {
      return candidate;
    }
  }
  throw new Error('Không thể tạo mã đơn hàng duy nhất, vui lòng thử lại');
};

const buildOrderIdSearchCondition = (rawSearch) => {
  const normalized = rawSearch.replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{24}$/.test(normalized)) {
    return { _id: new mongoose.Types.ObjectId(normalized) };
  }
  if (/^[0-9a-fA-F]{6,23}$/.test(normalized)) {
    return {
      $expr: {
        $regexMatch: {
          input: { $toString: '$_id' },
          regex: `${normalized}$`,
          options: 'i',
        },
      },
    };
  }
  return null;
};

const extractProductId = (item) => {
  const raw = item?.product?._id ?? item?.product ?? item?.productId ?? item?._id;
  return raw ? String(raw) : '';
};

const extractQuantity = (item) => Number(item?.quantity ?? item?.qty);

const rollbackStock = async (deductedItems) => {
  if (!deductedItems.length) return;

  await Product.bulkWrite(
    deductedItems.map(({ productId, quantity }) => ({
      updateOne: {
        filter: { _id: productId },
        update: { $inc: { stock: quantity } },
      },
    })),
    { ordered: false }
  );
};

export const createOrder = async (req, res, next) => {
  const startTime = performance.now();
  let deductedItems = [];

  try {
    const { shippingAddress, paymentMethod, items: bodyItems } = req.body || {};
    const resolvedPaymentMethod = paymentMethod ?? 'COD';

    const fullName =
      typeof shippingAddress?.fullName === 'string' ? shippingAddress.fullName.trim() : '';
    const phone =
      typeof shippingAddress?.phone === 'string' ? shippingAddress.phone.trim() : '';
    const address =
      typeof shippingAddress?.address === 'string' ? shippingAddress.address.trim() : '';

    if (!fullName || !phone || !address) {
      res.status(400);
      throw new Error('Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ nhận hàng');
    }

    const normalizedPaymentMethod =
      PAYMENT_METHOD_MAP[String(resolvedPaymentMethod).trim().toLowerCase()];
    if (!normalizedPaymentMethod) {
      res.status(400);
      throw new Error('Phương thức thanh toán không hợp lệ (chỉ hỗ trợ COD hoặc Bank)');
    }

    let rawItems;
    if (bodyItems !== undefined) {
      if (!Array.isArray(bodyItems)) {
        res.status(400);
        throw new Error('Danh sách sản phẩm đặt hàng không hợp lệ');
      }
      rawItems = bodyItems;
    } else {
      const user = await User.findById(req.user._id).select('cart').lean();
      if (!user) {
        res.status(404);
        throw new Error('Không tìm thấy người dùng');
      }
      rawItems = user.cart || [];
    }

    if (!rawItems.length) {
      res.status(400);
      throw new Error('Giỏ hàng trống, không thể tạo đơn hàng');
    }

    const quantityMap = new Map();
    for (const item of rawItems) {
      const productId = extractProductId(item);
      const quantity = extractQuantity(item);

      if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
        res.status(400);
        throw new Error('ID sản phẩm trong giỏ hàng không hợp lệ');
      }

      if (!Number.isInteger(quantity) || quantity < 1) {
        res.status(400);
        throw new Error('Số lượng sản phẩm phải là số nguyên lớn hơn hoặc bằng 1');
      }

      quantityMap.set(productId, (quantityMap.get(productId) || 0) + quantity);
    }

    const normalizedItems = Array.from(quantityMap.entries()).map(([productId, quantity]) => ({
      productId,
      quantity,
    }));

    // Trừ tồn kho nguyên tử (Atomic Conditional Update) chống Overselling 100%
    const deductionResults = await Promise.all(
      normalizedItems.map(async (item) => {
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: item.productId, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { returnDocument: 'after' }
        )
          .select('_id name price images stock')
          .lean();

        return { ...item, updatedProduct };
      })
    );

    const succeeded = deductionResults.filter((entry) => entry.updatedProduct !== null);
    const failed = deductionResults.filter((entry) => entry.updatedProduct === null);

    deductedItems = succeeded.map(({ productId, quantity }) => ({ productId, quantity }));

    if (failed.length > 0) {
      const failedIds = failed.map((entry) => entry.productId);
      const [, failedProducts] = await Promise.all([
        rollbackStock(deductedItems),
        Product.find({ _id: { $in: failedIds } }).select('_id name stock').lean(),
      ]);
      deductedItems = [];

      const failedProductMap = new Map(
        failedProducts.map((product) => [product._id.toString(), product])
      );

      const missingIds = failedIds.filter((id) => !failedProductMap.has(id));
      if (missingIds.length > 0 && failedProducts.length === 0) {
        res.status(404);
        throw new Error('Sản phẩm trong giỏ hàng không tồn tại hoặc đã bị xóa');
      }

      const outOfStockDetails = failed.map(({ productId }) => {
        const found = failedProductMap.get(productId);
        if (!found) return `Sản phẩm (${productId}) không tồn tại`;
        return found.stock <= 0
          ? `${found.name} (đã hết hàng)`
          : `${found.name} (chỉ còn ${found.stock})`;
      });

      res.status(400);
      throw new Error(`Không đủ số lượng tồn kho cho: ${outOfStockDetails.join(', ')}`);
    }

    const orderItems = succeeded.map(({ updatedProduct, quantity }) => ({
      product: updatedProduct._id,
      name: updatedProduct.name,
      price: updatedProduct.price,
      quantity,
      image: updatedProduct.images?.[0] || '',
    }));

    const totalAmount = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const orderCode = await generateUniqueOrderCode();

    const order = await Order.create({
      orderCode,
      user: req.user._id,
      items: orderItems,
      shippingAddress: {
        fullName,
        phone,
        address,
      },
      paymentMethod: normalizedPaymentMethod,
      totalAmount,
      status: 'Pending',
    });

    // Đơn hàng đã tạo thành công -> không rollback kho nữa
    deductedItems = [];
    invalidateProductCache();

    await User.updateOne({ _id: req.user._id }, { $set: { cart: [] } });

    const executionTimeMs = Number((performance.now() - startTime).toFixed(2));

    res.status(201).json({
      success: true,
      message: 'Đặt hàng thành công',
      order,
      metrics: {
        executionTimeMs,
      },
    });
  } catch (error) {
    if (deductedItems.length > 0) {
      await rollbackStock(deductedItems).catch(() => {});
    }
    next(error);
  }
};

export const getMyOrders = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = { user: req.user._id };

    if (status) {
      if (!VALID_STATUSES.includes(status)) {
        res.status(400);
        throw new Error('Trạng thái lọc đơn hàng không hợp lệ');
      }
      filter.status = status;
    }

    const trimmedSearch = typeof search === 'string' ? search.trim() : '';
    if (trimmedSearch) {
      const searchRegex = new RegExp(escapeRegex(trimmedSearch), 'i');
      const normalizedCodeSearch = trimmedSearch.replace(/^#/, '').trim();
      const orConditions = [{ 'items.name': searchRegex }];
      if (normalizedCodeSearch) {
        orConditions.push({
          orderCode: new RegExp(escapeRegex(normalizedCodeSearch), 'i'),
        });
      }
      const idCondition = buildOrderIdSearchCondition(trimmedSearch);
      if (idCondition) {
        orConditions.push(idCondition);
      }
      filter.$or = orConditions;
    }

    const { usePagination, page, limit, skip } = parsePagination(req.query, 10);

    let orders;
    let total;

    if (usePagination) {
      [orders, total] = await Promise.all([
        Order.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Order.countDocuments(filter),
      ]);
    } else {
      orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
      total = orders.length;
    }

    const pagination = buildPaginationMeta({ total, page, limit, usePagination });

    res.status(200).json({
      success: true,
      count: orders.length,
      total,
      orders,
      pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('ID đơn hàng không hợp lệ');
    }

    const order = await Order.findById(id)
      .populate('user', 'name email phone')
      .populate('items.product', 'name brand category price images stock')
      .lean();

    if (!order) {
      res.status(404);
      throw new Error('Không tìm thấy đơn hàng');
    }

    const orderOwnerId = order.user?._id
      ? order.user._id.toString()
      : String(order.user || '');
    const isOrderOwner = orderOwnerId === req.user._id.toString();

    if (req.user.role !== 'Owner' && !isOrderOwner) {
      res.status(403);
      throw new Error('Bạn không có quyền xem chi tiết đơn hàng này');
    }

    res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllOrders = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const filter = {};

    if (status) {
      if (!VALID_STATUSES.includes(status)) {
        res.status(400);
        throw new Error('Trạng thái lọc đơn hàng không hợp lệ');
      }
      filter.status = status;
    }

    const trimmedSearch = typeof search === 'string' ? search.trim() : '';
    if (trimmedSearch) {
      const searchRegex = new RegExp(escapeRegex(trimmedSearch), 'i');
      const matchedUsers = await User.find({
        $or: [{ name: searchRegex }, { email: searchRegex }, { phone: searchRegex }],
      })
        .select('_id')
        .lean();
      const matchedUserIds = matchedUsers.map((u) => u._id);

      const normalizedCodeSearch = trimmedSearch.replace(/^#/, '').trim();
      const orConditions = [
        { 'items.name': searchRegex },
        { 'shippingAddress.fullName': searchRegex },
        { 'shippingAddress.phone': searchRegex },
      ];

      if (normalizedCodeSearch) {
        orConditions.push({
          orderCode: new RegExp(escapeRegex(normalizedCodeSearch), 'i'),
        });
      }

      if (matchedUserIds.length > 0) {
        orConditions.push({ user: { $in: matchedUserIds } });
      }

      const idCondition = buildOrderIdSearchCondition(trimmedSearch);
      if (idCondition) {
        orConditions.push(idCondition);
      }

      filter.$or = orConditions;
    }

    const { usePagination, page, limit, skip } = parsePagination(req.query, 10);

    let orders;
    let total;

    if (usePagination) {
      [orders, total] = await Promise.all([
        Order.find(filter)
          .populate('user', 'name email phone')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Order.countDocuments(filter),
      ]);
    } else {
      orders = await Order.find(filter)
        .populate('user', 'name email phone')
        .sort({ createdAt: -1 })
        .lean();
      total = orders.length;
    }

    const pagination = buildPaginationMeta({ total, page, limit, usePagination });

    res.status(200).json({
      success: true,
      count: orders.length,
      total,
      orders,
      pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('ID đơn hàng không hợp lệ');
    }

    if (!VALID_STATUSES.includes(status)) {
      res.status(400);
      throw new Error(
        `Trạng thái đơn hàng không hợp lệ (chấp nhận: ${VALID_STATUSES.join(', ')})`
      );
    }

    if (status === 'Cancelled') {
      const cancelledOrder = await Order.findOneAndUpdate(
        { _id: id, status: { $ne: 'Cancelled' } },
        { $set: { status: 'Cancelled' } },
        { returnDocument: 'after' }
      )
        .populate('user', 'name email phone')
        .lean();

      if (!cancelledOrder) {
        const existingOrder = await Order.findById(id).select('_id status').lean();
        if (!existingOrder) {
          res.status(404);
          throw new Error('Không tìm thấy đơn hàng');
        }
        res.status(400);
        throw new Error('Đơn hàng đã ở trạng thái Cancelled trước đó');
      }

      if (cancelledOrder.items?.length) {
        await Product.bulkWrite(
          cancelledOrder.items.map((item) => ({
            updateOne: {
              filter: { _id: item.product },
              update: { $inc: { stock: item.quantity } },
            },
          })),
          { ordered: false }
        );
        invalidateProductCache();
      }

      return res.status(200).json({
        success: true,
        message: 'Đã hủy đơn hàng và hoàn lại tồn kho thành công',
        order: cancelledOrder,
      });
    }

    const order = await Order.findById(id);
    if (!order) {
      res.status(404);
      throw new Error('Không tìm thấy đơn hàng');
    }

    if (order.status === 'Cancelled') {
      res.status(400);
      throw new Error('Không thể thay đổi trạng thái của đơn hàng đã hủy');
    }

    order.status = status;
    await order.save();

    const updatedOrder = await Order.findById(order._id)
      .populate('user', 'name email phone')
      .lean();

    res.status(200).json({
      success: true,
      message: 'Cập nhật trạng thái đơn hàng thành công',
      order: updatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminStats = async (req, res, next) => {
  try {
    const [result] = await Order.aggregate([
      {
        $facet: {
          overview: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                totalRevenue: {
                  $sum: {
                    $cond: [{ $ne: ['$status', 'Cancelled'] }, '$totalAmount', 0],
                  },
                },
                completedRevenue: {
                  $sum: {
                    $cond: [{ $eq: ['$status', 'Completed'] }, '$totalAmount', 0],
                  },
                },
                pendingOrders: {
                  $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] },
                },
                processingOrders: {
                  $sum: { $cond: [{ $eq: ['$status', 'Processing'] }, 1, 0] },
                },
                completedOrders: {
                  $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] },
                },
                cancelledOrders: {
                  $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0] },
                },
              },
            },
          ],
          revenueByDay: [
            { $match: { status: { $ne: 'Cancelled' } } },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: '$createdAt',
                    timezone: 'Asia/Ho_Chi_Minh',
                  },
                },
                revenue: { $sum: '$totalAmount' },
                orders: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
            {
              $project: {
                _id: 0,
                date: '$_id',
                revenue: 1,
                orders: 1,
              },
            },
          ],
          revenueByMonth: [
            { $match: { status: { $ne: 'Cancelled' } } },
            {
              $group: {
                _id: {
                  year: { $year: { date: '$createdAt', timezone: 'Asia/Ho_Chi_Minh' } },
                  month: { $month: { date: '$createdAt', timezone: 'Asia/Ho_Chi_Minh' } },
                },
                revenue: { $sum: '$totalAmount' },
                orders: { $sum: 1 },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
              $project: {
                _id: 0,
                year: '$_id.year',
                monthNumber: '$_id.month',
                month: { $concat: ['T', { $toString: '$_id.month' }] },
                period: {
                  $concat: [
                    { $toString: '$_id.year' },
                    '-',
                    {
                      $cond: [
                        { $lt: ['$_id.month', 10] },
                        { $concat: ['0', { $toString: '$_id.month' }] },
                        { $toString: '$_id.month' },
                      ],
                    },
                  ],
                },
                revenue: 1,
                orders: 1,
              },
            },
          ],
          topProducts: [
            { $match: { status: { $ne: 'Cancelled' } } },
            { $unwind: '$items' },
            {
              $group: {
                _id: '$items.product',
                name: { $first: '$items.name' },
                image: { $first: '$items.image' },
                price: { $first: '$items.price' },
                totalSold: { $sum: '$items.quantity' },
                totalRevenue: {
                  $sum: { $multiply: ['$items.price', '$items.quantity'] },
                },
              },
            },
            { $sort: { totalSold: -1, totalRevenue: -1 } },
            { $limit: 5 },
            {
              $project: {
                _id: 0,
                productId: '$_id',
                name: 1,
                image: 1,
                price: 1,
                totalSold: 1,
                totalRevenue: 1,
              },
            },
          ],
        },
      },
    ]);

    const overview = result?.overview?.[0] || {
      totalOrders: 0,
      totalRevenue: 0,
      completedRevenue: 0,
      pendingOrders: 0,
      processingOrders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
    };

    res.status(200).json({
      success: true,
      totalRevenue: overview.totalRevenue,
      completedRevenue: overview.completedRevenue,
      totalOrders: overview.totalOrders,
      ordersByStatus: {
        Pending: overview.pendingOrders,
        Processing: overview.processingOrders,
        Completed: overview.completedOrders,
        Cancelled: overview.cancelledOrders,
      },
      revenueByDay: result?.revenueByDay || [],
      revenueByMonth: result?.revenueByMonth || [],
      topProducts: result?.topProducts || [],
    });
  } catch (error) {
    next(error);
  }
};
