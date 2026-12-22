import { performance } from 'node:perf_hooks';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import {
  isProductCacheEnabled,
  loadCatalogSnapshot,
  queryProductsInMemory,
  invalidateProductCache,
} from '../utils/productCache.js';
import {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
} from '../utils/pagination.js';

const SPEC_KEYS = ['switchType', 'sensor', 'dpi', 'pollingRate', 'connection'];
const DEFAULT_PRODUCTS_LIMIT = 12;

const SORT_MAP = {
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  newest: { createdAt: -1 },
};

const parseCsvList = (value) => {
  if (!value) return [];
  const raw = Array.isArray(value) ? value.join(',') : String(value);
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const normalizeExactFilter = (value) => {
  if (Array.isArray(value)) {
    const items = value.map((v) => String(v).trim()).filter(Boolean);
    if (!items.length) return null;
    return items.length === 1 ? items[0] : { $in: items };
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  return null;
};

const sanitizeSpecs = (specs) => {
  if (!specs || typeof specs !== 'object' || Array.isArray(specs)) return undefined;
  const cleaned = {};
  for (const key of SPEC_KEYS) {
    if (specs[key] !== undefined) {
      cleaned[key] = String(specs[key]).trim();
    }
  }
  return cleaned;
};

const sanitizeImages = (images, fallbackImage) => {
  if (Array.isArray(images)) {
    return images.map((img) => String(img).trim()).filter(Boolean);
  }
  if (typeof fallbackImage === 'string' && fallbackImage.trim()) {
    return [fallbackImage.trim()];
  }
  return undefined;
};

export const getProducts = async (req, res, next) => {
  try {
    const {
      q,
      category,
      brand,
      minPrice,
      maxPrice,
      switchType,
      sensor,
      dpi,
      pollingRate,
      connection,
      sort,
      page,
      limit,
    } = req.query;

    const filter = {};

    const categoryFilter = normalizeExactFilter(category);
    if (categoryFilter) {
      filter.category = categoryFilter;
    }

    const brands = parseCsvList(brand);
    if (brands.length === 1) {
      filter.brand = brands[0];
    } else if (brands.length > 1) {
      filter.brand = { $in: brands };
    }

    const priceRange = {};
    if (minPrice !== undefined && minPrice !== '') {
      const parsedMin = Number(minPrice);
      if (!Number.isFinite(parsedMin) || parsedMin < 0) {
        res.status(400);
        throw new Error('Giá trị minPrice không hợp lệ');
      }
      priceRange.$gte = parsedMin;
    }

    if (maxPrice !== undefined && maxPrice !== '') {
      const parsedMax = Number(maxPrice);
      if (!Number.isFinite(parsedMax) || parsedMax < 0) {
        res.status(400);
        throw new Error('Giá trị maxPrice không hợp lệ');
      }
      priceRange.$lte = parsedMax;
    }

    if (
      priceRange.$gte !== undefined &&
      priceRange.$lte !== undefined &&
      priceRange.$gte > priceRange.$lte
    ) {
      res.status(400);
      throw new Error('minPrice không được lớn hơn maxPrice');
    }

    if (Object.keys(priceRange).length > 0) {
      filter.price = priceRange;
    }

    const specParams = { switchType, sensor, dpi, pollingRate, connection };
    const specFilters = {};
    for (const key of SPEC_KEYS) {
      const specFilter = normalizeExactFilter(specParams[key]);
      if (specFilter) {
        filter[`specs.${key}`] = specFilter;
        specFilters[key] = specFilter;
      }
    }

    const keyword = typeof q === 'string' ? q.trim() : '';
    let keywordRegex = null;
    if (keyword) {
      keywordRegex = new RegExp(escapeRegex(keyword), 'i');
      filter.$or = [{ name: keywordRegex }, { brand: keywordRegex }, { category: keywordRegex }];
    }

    const sortOption = SORT_MAP[sort] || SORT_MAP.newest;

    const {
      usePagination,
      page: safePage,
      limit: parsedLimit,
      skip,
    } = parsePagination({ page, limit }, DEFAULT_PRODUCTS_LIMIT);

    const dbStart = performance.now();
    let products;
    let total;
    let pagination;
    let cacheHit = false;

    if (isProductCacheEnabled()) {
      const loaded = await loadCatalogSnapshot(() =>
        Product.find({}).sort({ createdAt: -1 }).lean()
      );
      cacheHit = loaded.cacheHit;
      ({ products, total, pagination } = queryProductsInMemory(loaded.snapshot, {
        categoryFilter,
        brands,
        priceRange,
        specFilters,
        keywordRegex,
        sort,
        usePagination,
        safePage,
        parsedLimit,
      }));
    } else if (usePagination) {
      [products, total] = await Promise.all([
        Product.find(filter).sort(sortOption).skip(skip).limit(parsedLimit).lean(),
        Product.countDocuments(filter),
      ]);
      pagination = buildPaginationMeta({
        total,
        page: safePage,
        limit: parsedLimit,
        usePagination,
      });
    } else {
      products = await Product.find(filter).sort(sortOption).lean();
      total = products.length;
      pagination = buildPaginationMeta({
        total,
        page: safePage,
        limit: parsedLimit,
        usePagination,
      });
    }

    const dbTimeMs = Number((performance.now() - dbStart).toFixed(2));

    res.status(200).json({
      success: true,
      products,
      total,
      pagination,
      metrics: {
        dbTimeMs,
        cacheHit,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getProductById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('ID sản phẩm không hợp lệ');
    }

    const product = await Product.findById(id).lean();
    if (!product) {
      res.status(404);
      throw new Error('Không tìm thấy sản phẩm');
    }

    const relatedProducts = await Product.find({
      category: product.category,
      _id: { $ne: product._id },
    })
      .sort({ createdAt: -1 })
      .limit(4)
      .lean();

    res.status(200).json({
      success: true,
      product,
      relatedProducts,
    });
  } catch (error) {
    next(error);
  }
};

export const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      brand,
      category,
      price,
      originalPrice = 0,
      stock = 0,
      images,
      image,
      description = '',
      specs,
    } = req.body;

    if (!name?.trim() || !brand?.trim() || !category?.trim() || price === undefined || price === '') {
      res.status(400);
      throw new Error('Vui lòng nhập đầy đủ tên, thương hiệu, danh mục và giá bán sản phẩm');
    }

    const parsedPrice = Number(price);
    const parsedOriginalPrice = Number(originalPrice);
    const parsedStock = Number(stock);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      res.status(400);
      throw new Error('Giá bán phải là số không âm');
    }

    if (!Number.isFinite(parsedOriginalPrice) || parsedOriginalPrice < 0) {
      res.status(400);
      throw new Error('Giá gốc phải là số không âm');
    }

    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      res.status(400);
      throw new Error('Số lượng tồn kho phải là số nguyên không âm');
    }

    const payload = {
      name: name.trim(),
      brand: brand.trim(),
      category: category.trim(),
      price: parsedPrice,
      originalPrice: parsedOriginalPrice,
      stock: parsedStock,
      images: sanitizeImages(images, image) ?? [],
      description: typeof description === 'string' ? description.trim() : '',
      specs: sanitizeSpecs(specs) ?? {},
    };

    const product = await Product.create(payload);
    invalidateProductCache();

    res.status(201).json({
      success: true,
      message: 'Tạo sản phẩm thành công',
      product,
    });
  } catch (error) {
    next(error);
  }
};

export const updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('ID sản phẩm không hợp lệ');
    }

    const product = await Product.findById(id);
    if (!product) {
      res.status(404);
      throw new Error('Không tìm thấy sản phẩm');
    }

    const {
      name,
      brand,
      category,
      price,
      originalPrice,
      stock,
      images,
      image,
      description,
      specs,
    } = req.body;

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) {
        res.status(400);
        throw new Error('Tên sản phẩm không được để trống');
      }
      product.name = trimmed;
    }

    if (brand !== undefined) {
      const trimmed = String(brand).trim();
      if (!trimmed) {
        res.status(400);
        throw new Error('Thương hiệu không được để trống');
      }
      product.brand = trimmed;
    }

    if (category !== undefined) {
      const trimmed = String(category).trim();
      if (!trimmed) {
        res.status(400);
        throw new Error('Danh mục không được để trống');
      }
      product.category = trimmed;
    }

    if (price !== undefined) {
      const parsedPrice = Number(price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        res.status(400);
        throw new Error('Giá bán phải là số không âm');
      }
      product.price = parsedPrice;
    }

    if (originalPrice !== undefined) {
      const parsedOriginalPrice = Number(originalPrice);
      if (!Number.isFinite(parsedOriginalPrice) || parsedOriginalPrice < 0) {
        res.status(400);
        throw new Error('Giá gốc phải là số không âm');
      }
      product.originalPrice = parsedOriginalPrice;
    }

    if (stock !== undefined) {
      const parsedStock = Number(stock);
      if (!Number.isInteger(parsedStock) || parsedStock < 0) {
        res.status(400);
        throw new Error('Số lượng tồn kho phải là số nguyên không âm');
      }
      product.stock = parsedStock;
    }

    const normalizedImages = sanitizeImages(images, image);
    if (normalizedImages !== undefined) {
      product.images = normalizedImages;
    }

    if (description !== undefined) {
      product.description = String(description).trim();
    }

    const normalizedSpecs = sanitizeSpecs(specs);
    if (normalizedSpecs !== undefined) {
      const currentSpecs = product.specs?.toObject ? product.specs.toObject() : product.specs || {};
      product.specs = { ...currentSpecs, ...normalizedSpecs };
    }

    await product.save();
    invalidateProductCache();

    res.status(200).json({
      success: true,
      message: 'Cập nhật sản phẩm thành công',
      product,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      throw new Error('ID sản phẩm không hợp lệ');
    }

    const product = await Product.findByIdAndDelete(id).lean();
    if (!product) {
      res.status(404);
      throw new Error('Không tìm thấy sản phẩm');
    }

    invalidateProductCache();

    res.status(200).json({
      success: true,
      message: 'Xóa sản phẩm thành công',
      product,
    });
  } catch (error) {
    next(error);
  }
};
