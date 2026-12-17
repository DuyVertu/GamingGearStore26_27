import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/Product.js';
import {
  isProductCacheEnabled,
  getCachedProducts,
  setCachedProducts,
  invalidateProductCache,
  loadCatalogSnapshot,
  queryProductsInMemory,
} from '../src/utils/productCache.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import { createTestOwner, sampleProducts } from './setup/fixtures.js';

describe('Product Catalog Cache (productCache.js)', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    invalidateProductCache();
    process.env.NODE_ENV = originalNodeEnv || 'test';
    jest.restoreAllMocks();
    await clearTestDb();
  });

  afterAll(async () => {
    invalidateProductCache();
    process.env.NODE_ENV = originalNodeEnv || 'test';
    await closeTestDb();
  });

  test('Giữ tách biệt môi trường test: tắt cache khi NODE_ENV === "test"', () => {
    process.env.NODE_ENV = 'test';
    expect(isProductCacheEnabled()).toBe(false);

    setCachedProducts(sampleProducts());
    expect(getCachedProducts()).toBeNull();
  });

  test('Kiểm tra cache miss -> cache hit, deduplicate in-flight warmup, lỗi loader và invalidateProductCache()', async () => {
    process.env.NODE_ENV = 'development';
    expect(isProductCacheEnabled()).toBe(true);

    const mockDocs = sampleProducts();
    const loaderFn = jest.fn(async () => mockDocs);

    // Gọi song song khi cache rỗng chỉ kích hoạt loaderFn đúng 1 lần
    const [first, concurrent] = await Promise.all([
      loadCatalogSnapshot(loaderFn),
      loadCatalogSnapshot(loaderFn),
    ]);
    expect(loaderFn).toHaveBeenCalledTimes(1);
    expect(first.cacheHit).toBe(false);
    expect(concurrent.cacheHit).toBe(false);
    expect(first.snapshot).toHaveLength(mockDocs.length);

    // Lần gọi tiếp theo trả về cacheHit = true mà không gọi lại loaderFn
    const second = await loadCatalogSnapshot(loaderFn);
    expect(second.cacheHit).toBe(true);
    expect(loaderFn).toHaveBeenCalledTimes(1);

    // Gọi invalidateProductCache() phải xóa snapshot và buộc tải lại ở lần kế tiếp
    invalidateProductCache();
    expect(getCachedProducts()).toBeNull();

    const afterInvalidate = await loadCatalogSnapshot(loaderFn);
    expect(afterInvalidate.cacheHit).toBe(false);
    expect(loaderFn).toHaveBeenCalledTimes(2);

    // Kiểm tra giới hạn đầu vào không hợp lệ (không phải mảng) và hết hạn TTL
    setCachedProducts('invalid');
    expect(getCachedProducts()).toBeNull();

    setCachedProducts(mockDocs);
    expect(getCachedProducts()).toHaveLength(mockDocs.length);
    const futureNow = Date.now() + 60_000;
    jest.spyOn(Date, 'now').mockReturnValue(futureNow);
    expect(getCachedProducts()).toBeNull();
    jest.restoreAllMocks();

    // Khi loaderFn thất bại, inFlightWarmup phải được giải phóng để lần sau có thể thử lại
    invalidateProductCache();
    const failingLoader = jest.fn(async () => {
      throw new Error('DB read error');
    });
    await expect(loadCatalogSnapshot(failingLoader)).rejects.toThrow('DB read error');
    const recovered = await loadCatalogSnapshot(loaderFn);
    expect(recovered.cacheHit).toBe(false);
    expect(loaderFn).toHaveBeenCalledTimes(3);
  });

  test('queryProductsInMemory lọc đa tiêu chí, sắp xếp và phân trang chính xác', () => {
    const now = Date.now();
    const snapshot = sampleProducts().map((item, idx) => ({
      ...item,
      createdAt: new Date(now - idx * 1000).toISOString(),
    }));

    const multiFilter = queryProductsInMemory(snapshot, {
      categoryFilter: { $in: ['Chuột', 'Bàn phím'] },
      brands: ['Logitech', 'Akko'],
      priceRange: { $gte: 2000000, $lte: 4000000 },
      specFilters: { pollingRate: '4000Hz' },
      keywordRegex: /Superlight/i,
      sort: 'price_asc',
      usePagination: false,
      safePage: 1,
      parsedLimit: null,
    });
    expect(multiFilter.total).toBe(1);
    expect(multiFilter.products[0].brand).toBe('Logitech');

    const descSorted = queryProductsInMemory(snapshot, {
      categoryFilter: 'Chuột',
      brands: ['Logitech'],
      priceRange: {},
      specFilters: {},
      keywordRegex: null,
      sort: 'price_desc',
      usePagination: true,
      safePage: 1,
      parsedLimit: 1,
    });
    expect(descSorted.total).toBe(2);
    expect(descSorted.products).toHaveLength(1);
    expect(descSorted.products[0].price).toBe(3290000);

    const defaultSorted = queryProductsInMemory(snapshot, {
      categoryFilter: null,
      brands: [],
      priceRange: {},
      specFilters: {},
      keywordRegex: null,
      sort: 'newest',
      usePagination: false,
      safePage: 1,
      parsedLimit: null,
    });
    expect(defaultSorted.total).toBe(snapshot.length);
  });

  test('Tích hợp GET /api/products cache hit và tự động invalidateProductCache() sau khi Owner CRUD', async () => {
    await Product.insertMany(sampleProducts());
    const { token: ownerToken } = await createTestOwner();

    process.env.NODE_ENV = 'development';

    // Lần truy vấn đầu tiên: warm-up cache (cacheHit: false)
    const firstRes = await request(app).get('/api/products').query({ category: 'Chuột' });
    expect(firstRes.status).toBe(200);
    expect(firstRes.body.total).toBe(3);
    expect(firstRes.body.metrics.cacheHit).toBe(false);

    // Lần truy vấn thứ hai: đọc từ RAM snapshot (cacheHit: true)
    const secondRes = await request(app)
      .get('/api/products')
      .query({ category: 'Chuột', sort: 'price_asc', page: 1, limit: 2 });
    expect(secondRes.status).toBe(200);
    expect(secondRes.body.total).toBe(3);
    expect(secondRes.body.products).toHaveLength(2);
    expect(secondRes.body.metrics.cacheHit).toBe(true);

    // Owner tạo sản phẩm mới -> invalidateProductCache() -> lần GET tiếp theo cacheHit: false và thấy sản phẩm mới
    const createRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Chuột Pulsar X2V2 Mini',
        brand: 'Pulsar',
        category: 'Chuột',
        price: 2590000,
        originalPrice: 2890000,
        stock: 8,
        specs: { sensor: 'PAW3395', pollingRate: '4000Hz' },
      });
    expect(createRes.status).toBe(201);

    const afterCreateRes = await request(app).get('/api/products').query({ category: 'Chuột' });
    expect(afterCreateRes.status).toBe(200);
    expect(afterCreateRes.body.total).toBe(4);
    expect(afterCreateRes.body.metrics.cacheHit).toBe(false);
  });
});
