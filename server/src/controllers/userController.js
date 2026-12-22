import mongoose from 'mongoose';
import User from '../models/User.js';
import Product from '../models/Product.js';
import {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
} from '../utils/pagination.js';

const extractProductId = (item) => {
  const raw = item?.product?._id ?? item?.product ?? item?.productId ?? item?._id;
  return raw ? String(raw) : '';
};

const extractQuantity = (item) => Number(item?.quantity ?? item?.qty);

const getPopulatedCart = async (userId) => {
  const user = await User.findById(userId).select('cart').populate('cart.product').lean();
  if (!user) return [];
  return (user.cart || []).filter((item) => item.product !== null);
};

export const getWishlist = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .select('wishlist')
      .populate('wishlist')
      .lean();

    if (!user) {
      res.status(404);
      throw new Error('Không tìm thấy người dùng');
    }

    const wishlist = (user.wishlist || []).filter(Boolean);

    res.status(200).json({
      success: true,
      wishlist,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleWishlist = async (req, res, next) => {
  try {
    const { productId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400);
      throw new Error('ID sản phẩm không hợp lệ');
    }

    const user = await User.findById(req.user._id).select('wishlist');
    if (!user) {
      res.status(404);
      throw new Error('Không tìm thấy người dùng');
    }

    const existingIndex = user.wishlist.findIndex((id) => id.toString() === productId);
    let action;

    if (existingIndex !== -1) {
      user.wishlist.splice(existingIndex, 1);
      action = 'removed';
    } else {
      const productExists = await Product.exists({ _id: productId });
      if (!productExists) {
        res.status(404);
        throw new Error('Không tìm thấy sản phẩm');
      }
      user.wishlist.push(productId);
      action = 'added';
    }

    await user.save();

    const updated = await User.findById(req.user._id)
      .select('wishlist')
      .populate('wishlist')
      .lean();
    const wishlist = (updated?.wishlist || []).filter(Boolean);

    res.status(200).json({
      success: true,
      action,
      isWishlisted: action === 'added',
      message:
        action === 'added'
          ? 'Đã thêm sản phẩm vào danh sách yêu thích'
          : 'Đã xóa sản phẩm khỏi danh sách yêu thích',
      wishlist,
    });
  } catch (error) {
    next(error);
  }
};

export const getCart = async (req, res, next) => {
  try {
    const cart = await getPopulatedCart(req.user._id);

    res.status(200).json({
      success: true,
      cart,
    });
  } catch (error) {
    next(error);
  }
};

export const mergeCart = async (req, res, next) => {
  try {
    const guestItems = Array.isArray(req.body) ? req.body : req.body?.items;

    if (!Array.isArray(guestItems)) {
      res.status(400);
      throw new Error('Danh sách sản phẩm giỏ hàng (items) phải là một mảng');
    }

    const user = await User.findById(req.user._id).select('cart');
    if (!user) {
      res.status(404);
      throw new Error('Không tìm thấy người dùng');
    }

    const combinedMap = new Map();

    for (const item of user.cart || []) {
      const productId = item.product?.toString();
      if (productId && mongoose.Types.ObjectId.isValid(productId) && item.quantity > 0) {
        combinedMap.set(productId, (combinedMap.get(productId) || 0) + item.quantity);
      }
    }

    for (const item of guestItems) {
      const productId = extractProductId(item);
      const qty = Math.floor(extractQuantity(item));

      if (
        !productId ||
        !mongoose.Types.ObjectId.isValid(productId) ||
        !Number.isFinite(qty) ||
        qty <= 0
      ) {
        continue;
      }

      combinedMap.set(productId, (combinedMap.get(productId) || 0) + qty);
    }

    const productIds = Array.from(combinedMap.keys());
    const products = productIds.length
      ? await Product.find({ _id: { $in: productIds } }).select('_id stock').lean()
      : [];

    const stockMap = new Map(products.map((p) => [p._id.toString(), p.stock]));
    const mergedCart = [];

    for (const [productId, requestedQty] of combinedMap.entries()) {
      const availableStock = stockMap.get(productId) ?? 0;
      if (availableStock <= 0) continue;

      mergedCart.push({
        product: productId,
        quantity: Math.min(requestedQty, availableStock),
      });
    }

    user.cart = mergedCart;
    await user.save();

    const cart = await getPopulatedCart(req.user._id);

    res.status(200).json({
      success: true,
      message: 'Đồng bộ giỏ hàng thành công',
      cart,
    });
  } catch (error) {
    next(error);
  }
};

export const updateCart = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('cart');
    if (!user) {
      res.status(404);
      throw new Error('Không tìm thấy người dùng');
    }

    if (Array.isArray(req.body?.items)) {
      const normalizedMap = new Map();

      for (const item of req.body.items) {
        const productId = extractProductId(item);
        const qty = extractQuantity(item);

        if (!mongoose.Types.ObjectId.isValid(productId)) {
          res.status(400);
          throw new Error('ID sản phẩm trong giỏ hàng không hợp lệ');
        }

        if (!Number.isInteger(qty)) {
          res.status(400);
          throw new Error('Số lượng sản phẩm phải là số nguyên');
        }

        if (qty > 0) {
          normalizedMap.set(productId, qty);
        } else {
          normalizedMap.delete(productId);
        }
      }

      const productIds = Array.from(normalizedMap.keys());
      const products = productIds.length
        ? await Product.find({ _id: { $in: productIds } }).select('_id name stock').lean()
        : [];
      const productMap = new Map(products.map((p) => [p._id.toString(), p]));
      const nextCart = [];

      for (const [productId, qty] of normalizedMap.entries()) {
        const product = productMap.get(productId);
        if (!product) {
          res.status(404);
          throw new Error('Không tìm thấy sản phẩm trong giỏ hàng');
        }
        if (product.stock <= 0) {
          res.status(400);
          throw new Error(`Sản phẩm "${product.name}" đã hết hàng`);
        }
        if (qty > product.stock) {
          res.status(400);
          throw new Error(
            `Sản phẩm "${product.name}" chỉ còn ${product.stock} sản phẩm trong kho`
          );
        }
        nextCart.push({ product: productId, quantity: qty });
      }

      user.cart = nextCart;
      await user.save();

      const cart = await getPopulatedCart(req.user._id);
      return res.status(200).json({
        success: true,
        message: 'Cập nhật giỏ hàng thành công',
        cart,
      });
    }

    const productId = extractProductId(req.body);
    const quantity = extractQuantity(req.body);

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400);
      throw new Error('ID sản phẩm không hợp lệ');
    }

    if (!Number.isInteger(quantity)) {
      res.status(400);
      throw new Error('Số lượng sản phẩm phải là số nguyên');
    }

    const existingIndex = user.cart.findIndex(
      (item) => item.product.toString() === productId
    );

    if (quantity <= 0) {
      if (existingIndex !== -1) {
        user.cart.splice(existingIndex, 1);
        await user.save();
      }

      const cart = await getPopulatedCart(req.user._id);
      return res.status(200).json({
        success: true,
        message: 'Đã xóa sản phẩm khỏi giỏ hàng',
        cart,
      });
    }

    const product = await Product.findById(productId).select('_id name stock').lean();
    if (!product) {
      res.status(404);
      throw new Error('Không tìm thấy sản phẩm');
    }

    if (product.stock <= 0) {
      res.status(400);
      throw new Error('Sản phẩm đã hết hàng');
    }

    if (quantity > product.stock) {
      res.status(400);
      throw new Error(`Số lượng vượt quá tồn kho (Còn ${product.stock} sản phẩm)`);
    }

    if (existingIndex !== -1) {
      user.cart[existingIndex].quantity = quantity;
    } else {
      user.cart.push({ product: productId, quantity });
    }

    await user.save();

    const cart = await getPopulatedCart(req.user._id);

    res.status(200).json({
      success: true,
      message: 'Cập nhật giỏ hàng thành công',
      cart,
    });
  } catch (error) {
    next(error);
  }
};

export const getUsers = async (req, res, next) => {
  try {
    const { role, isLocked, search } = req.query;
    const filter = {};

    if (role && ['Customer', 'Owner'].includes(role)) {
      filter.role = role;
    }

    if (isLocked === 'true' || isLocked === 'false') {
      filter.isLocked = isLocked === 'true';
    }

    const trimmedSearch = typeof search === 'string' ? search.trim() : '';
    if (trimmedSearch) {
      const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const { usePagination, page, limit, skip } = parsePagination(req.query, 10);

    let users;
    let total;

    if (usePagination) {
      [users, total] = await Promise.all([
        User.find(filter)
          .select('-password')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        User.countDocuments(filter),
      ]);
    } else {
      users = await User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .lean();
      total = users.length;
    }

    const pagination = buildPaginationMeta({ total, page, limit, usePagination });

    res.status(200).json({
      success: true,
      count: users.length,
      total,
      users,
      pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleUserLock = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('ID người dùng không hợp lệ');
    }

    if (req.user._id.toString() === id) {
      res.status(400);
      throw new Error('Không thể tự khóa tài khoản của chính mình');
    }

    const user = await User.findById(id).select('-password');
    if (!user) {
      res.status(404);
      throw new Error('Không tìm thấy người dùng');
    }

    user.isLocked = !user.isLocked;
    await user.save();

    res.status(200).json({
      success: true,
      message: user.isLocked
        ? 'Đã khóa tài khoản người dùng'
        : 'Đã mở khóa tài khoản người dùng',
      user,
    });
  } catch (error) {
    next(error);
  }
};
