import { performance } from 'node:perf_hooks';
import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/Product.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import {
  createTestOwner,
  createTestUser,
  sampleProducts,
} from './setup/fixtures.js';

describe('Scenario 2: Product & Multi-Filter (KPI 3) + Owner CRUD', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  test('Lọc đồng thời >= 4 tiêu chí (brand, minPrice/maxPrice, sensor, pollingRate) chính xác và đạt KPI (dbTimeMs < 50ms, API < 200ms)', async () => {
    await Product.insertMany(sampleProducts());
    // Warm-up query để tránh cold-start overhead đầu tiên của driver
    await request(app).get('/api/products?limit=1');

    const start = performance.now();
    const res = await request(app).get('/api/products').query({
      brand: 'Logitech',
      minPrice: 2000000,
      maxPrice: 4000000,
      sensor: 'HERO 2',
      pollingRate: '4000Hz',
    });
    const apiTimeMs = performance.now() - start;

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.total).toBe(1);
    expect(res.body.products).toHaveLength(1);
    expect(res.body.products[0].name).toContain('Superlight 2');
    expect(res.body.metrics.dbTimeMs).toBeLessThan(50);
    expect(apiTimeMs).toBeLessThan(200);
  });

  test('Lọc đồng thời >= 4 tiêu chí bàn phím (brand CSV, minPrice/maxPrice, switchType, pollingRate) + tìm kiếm, sắp xếp, phân trang', async () => {
    await Product.insertMany(sampleProducts());

    const start = performance.now();
    const filterRes = await request(app).get('/api/products').query({
      brand: 'Akko,Wooting',
      minPrice: 3000000,
      maxPrice: 5000000,
      switchType: 'Kailh Sakura Pink Magnetic',
      pollingRate: '8000Hz',
    });
    const apiTimeMs = performance.now() - start;

    expect(filterRes.status).toBe(200);
    expect(filterRes.body.total).toBe(1);
    expect(filterRes.body.products[0].brand).toBe('Akko');
    expect(filterRes.body.metrics.dbTimeMs).toBeLessThan(50);
    expect(apiTimeMs).toBeLessThan(200);

    // Tìm kiếm q + sort price_asc + pagination
    const pageRes = await request(app).get('/api/products').query({
      category: 'Chuột',
      sort: 'price_asc',
      page: 1,
      limit: 2,
    });
    expect(pageRes.status).toBe(200);
    expect(pageRes.body.total).toBe(3);
    expect(pageRes.body.products).toHaveLength(2);
    expect(pageRes.body.products[0].price).toBeLessThanOrEqual(
      pageRes.body.products[1].price
    );

    const searchRes = await request(app).get('/api/products').query({ q: 'Logitech' });
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.total).toBe(2);

    // minPrice > maxPrice phải trả 400
    const badPriceRes = await request(app).get('/api/products').query({
      minPrice: 5000000,
      maxPrice: 1000000,
    });
    expect(badPriceRes.status).toBe(400);
  });

  test('GET /api/products/:id trả về chi tiết sản phẩm + relatedProducts và xử lý lỗi ID', async () => {
    const inserted = await Product.insertMany(sampleProducts());
    const mouse = inserted[0];

    const res = await request(app).get(`/api/products/${mouse._id}`);
    expect(res.status).toBe(200);
    expect(res.body.product._id).toBe(mouse._id.toString());
    expect(res.body.relatedProducts.length).toBeGreaterThanOrEqual(1);
    expect(
      res.body.relatedProducts.every((p) => p.category === 'Chuột')
    ).toBe(true);

    const invalidIdRes = await request(app).get('/api/products/invalid-id');
    expect(invalidIdRes.status).toBe(400);

    const notFoundRes = await request(app).get(
      '/api/products/65f000000000000000000099'
    );
    expect(notFoundRes.status).toBe(404);
  });

  test('Owner thực hiện đầy đủ CRUD sản phẩm (Create, Update, Delete), Customer bị chặn 403', async () => {
    const { token: ownerToken } = await createTestOwner();
    const { token: customerToken } = await createTestUser();

    // Create validation fail
    const badCreateRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Thiếu trường' });
    expect(badCreateRes.status).toBe(400);

    // Create success
    const createRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Chuột Lamzu Atlantis Mini Pro',
        brand: 'Lamzu',
        category: 'Chuột',
        price: 2390000,
        originalPrice: 2690000,
        stock: 12,
        images: ['https://example.com/lamzu.jpg'],
        description: 'Chuột gaming siêu nhẹ 51g',
        specs: {
          switchType: 'Huano Blue Shell Pink Dot',
          sensor: 'PAW3395',
          dpi: '26,000 DPI',
          pollingRate: '4000Hz',
          connection: '2.4GHz Wireless',
        },
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    const productId = createRes.body.product._id;

    // Customer không được cập nhật hoặc xóa
    const customerUpdateRes = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ price: 1000 });
    expect(customerUpdateRes.status).toBe(403);

    // Owner update thành công (cập nhật giá, tồn kho và merge specs)
    const updateRes = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Chuột Lamzu Atlantis Mini 4K',
        price: 2490000,
        stock: 20,
        specs: { pollingRate: '8000Hz' },
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.product.name).toBe('Chuột Lamzu Atlantis Mini 4K');
    expect(updateRes.body.product.price).toBe(2490000);
    expect(updateRes.body.product.stock).toBe(20);
    expect(updateRes.body.product.specs.pollingRate).toBe('8000Hz');
    expect(updateRes.body.product.specs.sensor).toBe('PAW3395');

    // Update với dữ liệu sai
    const badUpdateRes = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ stock: -5 });
    expect(badUpdateRes.status).toBe(400);

    // Owner delete thành công
    const deleteRes = await request(app)
      .delete(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(deleteRes.status).toBe(200);

    const verifyDeleted = await request(app).get(`/api/products/${productId}`);
    expect(verifyDeleted.status).toBe(404);
  });
});
