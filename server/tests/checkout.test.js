import { performance } from 'node:perf_hooks';
import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/Product.js';
import User from '../src/models/User.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import { createTestUser, createTestProduct } from './setup/fixtures.js';

const validShipping = {
  fullName: 'Nguyễn Văn Gamer',
  phone: '0987654321',
  address: '123 Nguyễn Trãi, Q.1, TP.HCM',
};

describe('Scenario 4: Checkout & Anti-Overselling (KPI 1 & KPI 2)', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  test('Đặt sản phẩm stock: 0 hoặc vượt tồn kho phải trả lỗi 400 và không bị tồn kho âm', async () => {
    const outOfStockProduct = await createTestProduct({
      name: 'Wooting 60HE+',
      stock: 0,
      price: 5490000,
    });
    const lowStockProduct = await createTestProduct({
      name: 'Logitech GPX 2',
      stock: 3,
      price: 3290000,
    });

    const { token } = await createTestUser();

    // Đặt sản phẩm stock = 0
    const resZero = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        shippingAddress: validShipping,
        paymentMethod: 'COD',
        items: [{ productId: outOfStockProduct._id.toString(), quantity: 1 }],
      });
    expect(resZero.status).toBe(400);
    expect(resZero.body.success).toBe(false);

    const dbZero = await Product.findById(outOfStockProduct._id).lean();
    expect(dbZero.stock).toBe(0);

    // Đặt vượt tồn kho (stock 3, đặt 5)
    const resOver = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        shippingAddress: validShipping,
        paymentMethod: 'Bank',
        items: [{ productId: lowStockProduct._id.toString(), quantity: 5 }],
      });
    expect(resOver.status).toBe(400);

    const dbLow = await Product.findById(lowStockProduct._id).lean();
    expect(dbLow.stock).toBe(3);
  });

  test('Đơn hàng nhiều món có 1 món thiếu kho phải rollback tồn kho các món còn lại nguyên vẹn', async () => {
    const productOk = await createTestProduct({ name: 'Mouse OK', stock: 6, price: 1000000 });
    const productShort = await createTestProduct({ name: 'Keyboard Short', stock: 1, price: 2000000 });
    const { token } = await createTestUser();

    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        shippingAddress: validShipping,
        paymentMethod: 'COD',
        items: [
          { productId: productOk._id.toString(), quantity: 2 },
          { productId: productShort._id.toString(), quantity: 3 },
        ],
      });

    expect(res.status).toBe(400);

    // Kiểm tra tồn kho cả 2 món vẫn nguyên vẹn (đã rollback món 1)
    const [dbOk, dbShort] = await Promise.all([
      Product.findById(productOk._id).lean(),
      Product.findById(productShort._id).lean(),
    ]);
    expect(dbOk.stock).toBe(6);
    expect(dbShort.stock).toBe(1);
  });

  test('Chống Overselling khi 2 request đồng thời đặt sản phẩm chỉ còn 1 tồn kho', async () => {
    const limitedProduct = await createTestProduct({
      name: 'Razer Viper Mini SE',
      stock: 1,
      price: 7500000,
    });
    const [{ token: token1 }, { token: token2 }] = await Promise.all([
      createTestUser(),
      createTestUser(),
    ]);

    const payload = {
      shippingAddress: validShipping,
      paymentMethod: 'COD',
      items: [{ productId: limitedProduct._id.toString(), quantity: 1 }],
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token1}`)
        .send(payload),
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token2}`)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const dbProduct = await Product.findById(limitedProduct._id).lean();
    expect(dbProduct.stock).toBe(0);
  });

  test('Đặt hàng thành công từ giỏ hàng trả 201 (< 300ms), trừ đúng stock và tự xóa giỏ hàng', async () => {
    const productA = await createTestProduct({ name: 'GPX 2', stock: 10, price: 3000000 });
    const productB = await createTestProduct({ name: 'Artisan Zero', stock: 5, price: 1500000 });
    const { user, token } = await createTestUser();

    // Đưa sản phẩm vào giỏ hàng của user
    await User.findByIdAndUpdate(user._id, {
      cart: [
        { product: productA._id, quantity: 2 },
        { product: productB._id, quantity: 1 },
      ],
    });

    const start = performance.now();
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        shippingAddress: validShipping,
        paymentMethod: 'COD',
      });
    const apiTimeMs = performance.now() - start;

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.order.orderCode).toMatch(/^GG\d{6}$/);
    expect(res.body.order.totalAmount).toBe(3000000 * 2 + 1500000);
    expect(res.body.order.status).toBe('Pending');
    expect(res.body.metrics.executionTimeMs).toBeLessThan(300);
    expect(apiTimeMs).toBeLessThan(300);

    // Stock giảm chính xác
    const [dbA, dbB, dbUser] = await Promise.all([
      Product.findById(productA._id).lean(),
      Product.findById(productB._id).lean(),
      User.findById(user._id).lean(),
    ]);
    expect(dbA.stock).toBe(8);
    expect(dbB.stock).toBe(4);
    // Giỏ hàng tự động xóa rỗng
    expect(dbUser.cart).toHaveLength(0);
  });

  test('Từ chối đặt hàng khi thiếu địa chỉ, sai paymentMethod, hoặc giỏ hàng trống (400)', async () => {
    const { token } = await createTestUser();

    const noAddressRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: { fullName: 'A' }, paymentMethod: 'COD' });
    expect(noAddressRes.status).toBe(400);

    const badPaymentRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: validShipping, paymentMethod: 'Crypto' });
    expect(badPaymentRes.status).toBe(400);

    const emptyCartRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: validShipping, paymentMethod: 'COD' });
    expect(emptyCartRes.status).toBe(400);
  });

  test('POST /api/orders tự sinh orderCode khớp /^GG\\d{6}$/ duy nhất và mặc định paymentMethod là COD', async () => {
    const product = await createTestProduct({
      name: 'Logitech G Pro X Superlight 2',
      stock: 10,
      price: 3290000,
    });
    const { token } = await createTestUser();

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({
          shippingAddress: validShipping,
          items: [{ productId: product._id.toString(), quantity: 1 }],
        }),
      request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({
          shippingAddress: validShipping,
          items: [{ productId: product._id.toString(), quantity: 1 }],
        }),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
    expect(res1.body.order.paymentMethod).toBe('COD');
    expect(res2.body.order.paymentMethod).toBe('COD');
    expect(res1.body.order.orderCode).toMatch(/^GG\d{6}$/);
    expect(res2.body.order.orderCode).toMatch(/^GG\d{6}$/);
    expect(res1.body.order.orderCode).not.toBe(res2.body.order.orderCode);
  });
});
