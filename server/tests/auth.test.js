import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { errorHandler } from '../src/middlewares/errorMiddleware.js';
import User from '../src/models/User.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import { createTestUser, createTestOwner } from './setup/fixtures.js';

describe('Scenario 1: Auth & Security Integration Tests', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  test('GET /api/health trả về 200 ok và đường dẫn không tồn tại trả về 404', async () => {
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.success).toBe(true);
    expect(healthRes.body.status).toBe('ok');

    const notFoundRes = await request(app).get('/api/does-not-exist');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.success).toBe(false);
  });

  test('Đăng ký tài khoản mới thành công: băm mật khẩu bằng bcrypt và cấp JWT hợp lệ', async () => {
    const payload = {
      name: 'Trần Minh Esports',
      email: 'MinhEsports@GamingGear.VN',
      password: 'SecretPassword123',
      phone: '0909123456',
      address: '45 Lê Lợi, Q.1, TP.HCM',
      role: 'Owner', // cố tình truyền Owner để đảm bảo backend ép về Customer
    };

    const res = await request(app).post('/api/auth/register').send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('minhesports@gaminggear.vn');
    expect(res.body.user.role).toBe('Customer');
    expect(res.body.user.password).toBeUndefined();

    // Kiểm tra JWT payload
    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.id).toBe(res.body.user._id);
    expect(decoded.role).toBe('Customer');

    // Kiểm tra mật khẩu trong DB đã băm bcrypt
    const dbUser = await User.findById(res.body.user._id);
    expect(dbUser.password).not.toBe(payload.password);
    expect(dbUser.password).toMatch(/^\$2[aby]\$10\$/);
    expect(await bcrypt.compare(payload.password, dbUser.password)).toBe(true);

    // Đăng ký trùng email phải trả 409
    const dupRes = await request(app).post('/api/auth/register').send(payload);
    expect(dupRes.status).toBe(409);
  });

  test('Đăng ký thiếu trường hoặc mật khẩu < 6 ký tự trả lỗi 400', async () => {
    const missingRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'a@test.com' });
    expect(missingRes.status).toBe(400);

    const shortPwRes = await request(app).post('/api/auth/register').send({
      name: 'User A',
      email: 'a@test.com',
      password: '123',
    });
    expect(shortPwRes.status).toBe(400);
  });

  test('Đăng nhập sai mật khẩu trả 401, đúng mật khẩu trả 200 + JWT', async () => {
    await createTestUser({
      email: 'login@gaminggear.vn',
      password: 'CorrectPassword1',
    });

    const missingRes = await request(app).post('/api/auth/login').send({
      email: 'login@gaminggear.vn',
    });
    expect(missingRes.status).toBe(400);

    const wrongRes = await request(app).post('/api/auth/login').send({
      email: 'login@gaminggear.vn',
      password: 'WrongPassword!',
    });
    expect(wrongRes.status).toBe(401);
    expect(wrongRes.body.success).toBe(false);

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'login@gaminggear.vn',
      password: 'CorrectPassword1',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
    expect(okRes.body.token).toBeTruthy();
    expect(okRes.body.user.email).toBe('login@gaminggear.vn');
  });

  test('Lấy và cập nhật profile thành công, từ chối tên rỗng', async () => {
    const { token } = await createTestUser();

    const getRes = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.user.password).toBeUndefined();

    const invalidRes = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '   ' });
    expect(invalidRes.status).toBe(400);

    const updateRes = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Nguyễn Văn Pro',
        phone: '0911222333',
        address: '99 Điện Biên Phủ, TP.HCM',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.user.name).toBe('Nguyễn Văn Pro');
    expect(updateRes.body.user.phone).toBe('0911222333');
    expect(updateRes.body.user.address).toBe('99 Điện Biên Phủ, TP.HCM');
  });

  test('Đổi mật khẩu: kiểm tra validation, mật khẩu cũ sai/đúng và đăng nhập lại', async () => {
    const { token } = await createTestUser({
      email: 'changepw@gaminggear.vn',
      password: 'OldPassword123',
    });

    // Sai mật khẩu cũ
    const wrongOldRes = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'WrongOldPassword', newPassword: 'NewPassword456' });
    expect(wrongOldRes.status).toBe(400);

    // Mật khẩu mới trùng mật khẩu cũ
    const samePwRes = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'OldPassword123', newPassword: 'OldPassword123' });
    expect(samePwRes.status).toBe(400);

    // Mật khẩu mới < 6 ký tự
    const shortRes = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'OldPassword123', newPassword: '123' });
    expect(shortRes.status).toBe(400);

    // Đổi thành công
    const okRes = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'OldPassword123', newPassword: 'NewPassword456' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);

    // Mật khẩu cũ không đăng nhập được nữa
    const oldLoginRes = await request(app).post('/api/auth/login').send({
      email: 'changepw@gaminggear.vn',
      password: 'OldPassword123',
    });
    expect(oldLoginRes.status).toBe(401);

    // Mật khẩu mới đăng nhập thành công
    const newLoginRes = await request(app).post('/api/auth/login').send({
      email: 'changepw@gaminggear.vn',
      password: 'NewPassword456',
    });
    expect(newLoginRes.status).toBe(200);
  });

  test('Chặn request thiếu token / token sai (401) và chặn Customer gọi route Owner (403)', async () => {
    // Thiếu token
    const noTokenRes = await request(app).get('/api/auth/profile');
    expect(noTokenRes.status).toBe(401);

    // Token không hợp lệ
    const badTokenRes = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badTokenRes.status).toBe(401);

    // Customer gọi các route Owner phải bị chặn 403
    const { token: customerToken } = await createTestUser();

    const createProductRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Test', brand: 'Test', category: 'Chuột', price: 100000 });
    expect(createProductRes.status).toBe(403);

    const statsRes = await request(app)
      .get('/api/orders/stats')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(statsRes.status).toBe(403);

    const usersRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(usersRes.status).toBe(403);

    // Owner truy cập được route Owner
    const { token: ownerToken } = await createTestOwner();
    const ownerStatsRes = await request(app)
      .get('/api/orders/stats')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerStatsRes.status).toBe(200);
  });

  test('Chặn tài khoản bị khóa (isLocked: true) cả khi login lẫn khi dùng token cũ (403)', async () => {
    const { user, token } = await createTestUser({
      email: 'locked@gaminggear.vn',
      password: 'Password123',
      isLocked: true,
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: user.email,
      password: 'Password123',
    });
    expect(loginRes.status).toBe(403);

    const protectedRes = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(protectedRes.status).toBe(403);
  });

  test('Centralized errorHandler xử lý chuẩn CastError (400), ValidationError (400), DuplicateKey 11000 (409) và TokenExpiredError (401)', () => {
    const createMockRes = () => {
      const res = { statusCode: 200 };
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.json = (body) => {
        res.body = body;
        return res;
      };
      return res;
    };

    const castRes = createMockRes();
    errorHandler({ name: 'CastError', kind: 'ObjectId', message: 'Cast failed' }, {}, castRes, () => {});
    expect(castRes.statusCode).toBe(400);

    const valRes = createMockRes();
    errorHandler(
      { name: 'ValidationError', errors: { name: { message: 'Thiếu tên' } } },
      {},
      valRes,
      () => {}
    );
    expect(valRes.statusCode).toBe(400);
    expect(valRes.body.message).toContain('Thiếu tên');

    const dupRes = createMockRes();
    errorHandler({ code: 11000, keyValue: { email: 'a@b.com' } }, {}, dupRes, () => {});
    expect(dupRes.statusCode).toBe(409);

    const jwtRes = createMockRes();
    errorHandler({ name: 'TokenExpiredError', message: 'jwt expired' }, {}, jwtRes, () => {});
    expect(jwtRes.statusCode).toBe(401);
  });
});
