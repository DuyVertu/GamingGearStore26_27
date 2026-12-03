import request from 'supertest';
import app from '../src/app.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import {
  createTestOwner,
  createTestUser,
  createTestProduct,
} from './setup/fixtures.js';

const shippingAddress = {
  fullName: 'Trần Hoàng Pro',
  phone: '0905556667',
  address: '50 Pasteur, Q.1, TP.HCM',
};

describe('Scenario 6: Admin Stats & User Lock', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  test('Owner lấy thống kê doanh thu, phân bổ trạng thái và top sản phẩm bán chạy (loại trừ đơn Cancelled)', async () => {
    const mouse = await createTestProduct({ name: 'Logitech GPX 2', price: 3000000, stock: 20 });
    const keyboard = await createTestProduct({ name: 'Akko MOD007B', price: 2000000, stock: 20 });
    const { token: customerToken } = await createTestUser();
    const { token: ownerToken } = await createTestOwner();

    // Đơn 1: Completed -> 2 Mouse = 6,000,000
    const order1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress,
        paymentMethod: 'COD',
        items: [{ productId: mouse._id.toString(), quantity: 2 }],
      });
    await request(app)
      .patch(`/api/orders/${order1.body.order._id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Completed' });

    // Đơn 2: Processing -> 1 Mouse + 3 Keyboard = 9,000,000
    const order2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress,
        paymentMethod: 'Bank',
        items: [
          { productId: mouse._id.toString(), quantity: 1 },
          { productId: keyboard._id.toString(), quantity: 3 },
        ],
      });
    await request(app)
      .patch(`/api/orders/${order2.body.order._id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Processing' });

    // Đơn 3: Cancelled -> 5 Mouse = 15,000,000 (không được tính vào doanh thu & top sản phẩm)
    const order3 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress,
        paymentMethod: 'COD',
        items: [{ productId: mouse._id.toString(), quantity: 5 }],
      });
    await request(app)
      .patch(`/api/orders/${order3.body.order._id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'Cancelled' });

    const statsRes = await request(app)
      .get('/api/orders/stats')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(statsRes.status).toBe(200);
    expect(statsRes.body.success).toBe(true);
    expect(statsRes.body.totalOrders).toBe(3);
    expect(statsRes.body.totalRevenue).toBe(15000000); // 6M + 9M (bỏ qua 15M đã hủy)
    expect(statsRes.body.completedRevenue).toBe(6000000);
    expect(statsRes.body.ordersByStatus).toEqual({
      Pending: 0,
      Processing: 1,
      Completed: 1,
      Cancelled: 1,
    });
    expect(statsRes.body.revenueByDay.length).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.revenueByMonth.length).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.topProducts).toHaveLength(2);
    // Mouse bán 3 (9M), Keyboard bán 3 (6M) -> Mouse đứng đầu do doanh thu cao hơn
    expect(statsRes.body.topProducts[0].name).toBe('Logitech GPX 2');
    expect(statsRes.body.topProducts[0].totalSold).toBe(3);
    expect(statsRes.body.topProducts[1].name).toBe('Akko MOD007B');
    expect(statsRes.body.topProducts[1].totalSold).toBe(3);
  });

  test('Owner xem danh sách người dùng và khóa/mở khóa tài khoản Customer', async () => {
    const { user: customer, token: customerToken } = await createTestUser({
      name: 'Khách Hàng Test',
      email: 'target@gaminggear.vn',
      password: 'Password123',
    });
    const { user: owner, token: ownerToken } = await createTestOwner();

    // Lấy danh sách user (có lọc role & search)
    const listRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .query({ role: 'Customer', isLocked: 'false', search: 'target' });
    expect(listRes.status).toBe(200);
    expect(listRes.body.count).toBe(1);
    expect(listRes.body.users[0].email).toBe('target@gaminggear.vn');
    expect(listRes.body.users[0].password).toBeUndefined();

    // Owner không được tự khóa chính mình
    const selfLockRes = await request(app)
      .patch(`/api/users/${owner._id}/lock`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(selfLockRes.status).toBe(400);

    // Owner khóa tài khoản Customer
    const lockRes = await request(app)
      .patch(`/api/users/${customer._id}/lock`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(lockRes.status).toBe(200);
    expect(lockRes.body.user.isLocked).toBe(true);

    // Customer bị khóa không thể gọi API hay đăng nhập (403)
    const blockedProfile = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(blockedProfile.status).toBe(403);

    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'target@gaminggear.vn',
      password: 'Password123',
    });
    expect(blockedLogin.status).toBe(403);

    // Owner mở khóa tài khoản Customer
    const unlockRes = await request(app)
      .patch(`/api/users/${customer._id}/lock`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(unlockRes.status).toBe(200);
    expect(unlockRes.body.user.isLocked).toBe(false);

    // Customer đăng nhập lại thành công
    const reloginRes = await request(app).post('/api/auth/login').send({
      email: 'target@gaminggear.vn',
      password: 'Password123',
    });
    expect(reloginRes.status).toBe(200);

    // ID không hợp lệ (400) & không tồn tại (404)
    const invalidIdRes = await request(app)
      .patch('/api/users/not-valid-id/lock')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invalidIdRes.status).toBe(400);

    const notFoundRes = await request(app)
      .patch('/api/users/65f000000000000000000099/lock')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(notFoundRes.status).toBe(404);
  });
});
