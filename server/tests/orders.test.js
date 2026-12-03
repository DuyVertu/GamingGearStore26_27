import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/Product.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import {
  createTestOwner,
  createTestUser,
  createTestProduct,
} from './setup/fixtures.js';

const shippingAddress = {
  fullName: 'Lê Minh Esports',
  phone: '0912345678',
  address: '88 Cách Mạng Tháng 8, Q.3, TP.HCM',
};

describe('Scenario 5: Order Lifecycle & Restock', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  test('Customer lấy danh sách đơn của chính mình và Owner xem/lọc toàn bộ đơn hàng', async () => {
    const product = await createTestProduct({ stock: 10, price: 2500000 });
    const { token: customer1Token } = await createTestUser();
    const { token: customer2Token } = await createTestUser();
    const { token: ownerToken } = await createTestOwner();

    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        shippingAddress,
        paymentMethod: 'COD',
        items: [{ productId: product._id.toString(), quantity: 2 }],
      });

    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({
        shippingAddress,
        paymentMethod: 'Bank',
        items: [{ productId: product._id.toString(), quantity: 1 }],
      });

    // Customer 1 chỉ thấy đơn của mình
    const myOrdersRes = await request(app)
      .get('/api/orders/my-orders')
      .set('Authorization', `Bearer ${customer1Token}`);
    expect(myOrdersRes.status).toBe(200);
    expect(myOrdersRes.body.count).toBe(1);
    expect(myOrdersRes.body.orders[0].totalAmount).toBe(5000000);

    // Owner lấy toàn bộ đơn (có lọc & phân trang)
    const allOrdersRes = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .query({ status: 'Pending', page: 1, limit: 1 });
    expect(allOrdersRes.status).toBe(200);
    expect(allOrdersRes.body.total).toBe(2);
    expect(allOrdersRes.body.orders).toHaveLength(1);

    // Lọc status không hợp lệ trả 400
    const badStatusFilter = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .query({ status: 'UnknownStatus' });
    expect(badStatusFilter.status).toBe(400);
  });

  test('Owner đổi trạng thái đơn sang Cancelled phải tự động hoàn lại đúng stock và chặn hủy lặp/đổi lại trạng thái', async () => {
    const productA = await createTestProduct({ name: 'Mouse A', stock: 10, price: 2000000 });
    const productB = await createTestProduct({ name: 'Keyboard B', stock: 5, price: 3000000 });
    const { token: customerToken } = await createTestUser();
    const { token: ownerToken } = await createTestOwner();

    // Tạo đơn 1: trừ 3 Mouse A (còn 7) và 2 Keyboard B (còn 3)
    const order1Res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress,
        paymentMethod: 'COD',
        items: [
          { productId: productA._id.toString(), quantity: 3 },
          { productId: productB._id.toString(), quantity: 2 },
        ],
      });
    expect(order1Res.status).toBe(201);
    const order1Id = order1Res.body.order._id;

    let [dbA, dbB] = await Promise.all([
      Product.findById(productA._id).lean(),
      Product.findById(productB._id).lean(),
    ]);
    expect(dbA.stock).toBe(7);
    expect(dbB.stock).toBe(3);

    // Customer không có quyền đổi trạng thái đơn -> 403
    const forbiddenRes = await request(app)
      .patch(`/api/orders/${order1Id}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'Cancelled' });
    expect(forbiddenRes.status).toBe(403);

    // Owner đổi sang Processing trước
    const processingRes = await request(app)
      .patch(`/api/orders/${order1Id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Processing' });
    expect(processingRes.status).toBe(200);
    expect(processingRes.body.order.status).toBe('Processing');

    // Owner đổi sang Cancelled -> phải hoàn lại đúng stock (7+3=10, 3+2=5)
    const cancelRes = await request(app)
      .patch(`/api/orders/${order1Id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Cancelled' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.order.status).toBe('Cancelled');

    [dbA, dbB] = await Promise.all([
      Product.findById(productA._id).lean(),
      Product.findById(productB._id).lean(),
    ]);
    expect(dbA.stock).toBe(10);
    expect(dbB.stock).toBe(5);

    // Hủy lại đơn đã Cancelled phải trả 400 và KHÔNG cộng dồn tồn kho thêm
    const cancelAgainRes = await request(app)
      .patch(`/api/orders/${order1Id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Cancelled' });
    expect(cancelAgainRes.status).toBe(400);

    const dbAAfterDoubleCancel = await Product.findById(productA._id).lean();
    expect(dbAAfterDoubleCancel.stock).toBe(10);

    // Đổi đơn đã Cancelled sang Completed -> 400
    const reopenRes = await request(app)
      .patch(`/api/orders/${order1Id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Completed' });
    expect(reopenRes.status).toBe(400);

    // Validate ID/status không hợp lệ -> 400
    const badIdRes = await request(app)
      .patch('/api/orders/invalid-id/status')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Completed' });
    expect(badIdRes.status).toBe(400);

    const badStatusRes = await request(app)
      .patch(`/api/orders/${order1Id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Shipped' });
    expect(badStatusRes.status).toBe(400);
  });
});
