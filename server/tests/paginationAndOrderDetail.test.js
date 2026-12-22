import request from 'supertest';
import app from '../src/app.js';
import Product from '../src/models/Product.js';
import {
  invalidateProductCache,
  queryProductsInMemory,
} from '../src/utils/productCache.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import {
  createTestOwner,
  createTestUser,
  createTestProduct,
  sampleProducts,
} from './setup/fixtures.js';

describe('Pagination, Order Search/Filter, and Order Detail (Anti-IDOR)', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    invalidateProductCache();
    process.env.NODE_ENV = originalNodeEnv || 'test';
    await clearTestDb();
  });

  afterAll(async () => {
    invalidateProductCache();
    process.env.NODE_ENV = originalNodeEnv || 'test';
    await closeTestDb();
  });

  describe('GET /api/products pagination (DB & productCache.js)', () => {
    test('Trả đầy đủ sản phẩm kèm metadata pagination khi không truyền page/limit, và cắt trang chuẩn ở nhánh MongoDB', async () => {
      await Product.insertMany(sampleProducts());

      // Không truyền page/limit -> giữ tương thích trả toàn bộ + metadata pagination
      const allRes = await request(app).get('/api/products');
      expect(allRes.status).toBe(200);
      expect(allRes.body.success).toBe(true);
      expect(allRes.body.total).toBe(5);
      expect(allRes.body.products).toHaveLength(5);
      expect(allRes.body.pagination).toEqual({
        page: 1,
        limit: 5,
        total: 5,
        totalPages: 1,
      });

      // Không có sản phẩm khớp -> totalPages = 0
      const emptyRes = await request(app)
        .get('/api/products')
        .query({ brand: 'NonExistentBrand' });
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.products).toHaveLength(0);
      expect(emptyRes.body.pagination).toEqual({
        page: 1,
        limit: 0,
        total: 0,
        totalPages: 0,
      });

      // Cắt trang chuẩn qua MongoDB (page=1,2,3 với limit=2, sort=price_asc)
      const [p1, p2, p3] = await Promise.all([
        request(app).get('/api/products').query({ sort: 'price_asc', page: 1, limit: 2 }),
        request(app).get('/api/products').query({ sort: 'price_asc', page: 2, limit: 2 }),
        request(app).get('/api/products').query({ sort: 'price_asc', page: 3, limit: 2 }),
      ]);

      expect(p1.status).toBe(200);
      expect(p1.body.metrics.cacheHit).toBe(false);
      expect(p1.body.products).toHaveLength(2);
      expect(p1.body.pagination).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3 });

      expect(p2.status).toBe(200);
      expect(p2.body.products).toHaveLength(2);
      expect(p2.body.pagination).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3 });

      expect(p3.status).toBe(200);
      expect(p3.body.products).toHaveLength(1);
      expect(p3.body.pagination).toEqual({ page: 3, limit: 2, total: 5, totalPages: 3 });

      const combinedIds = [
        ...p1.body.products.map((p) => p._id),
        ...p2.body.products.map((p) => p._id),
        ...p3.body.products.map((p) => p._id),
      ];
      expect(new Set(combinedIds).size).toBe(5);
      expect(p1.body.products[1].price).toBeLessThanOrEqual(p2.body.products[0].price);

      // Chỉ truyền page (không truyền limit) -> dùng limit mặc định 12
      const pageOnlyRes = await request(app).get('/api/products').query({ page: 1 });
      expect(pageOnlyRes.status).toBe(200);
      expect(pageOnlyRes.body.pagination).toEqual({
        page: 1,
        limit: 12,
        total: 5,
        totalPages: 1,
      });
    });

    test('Phân trang chính xác ở nhánh productCache.js (cache miss -> cache hit) khớp hoàn toàn với DB', async () => {
      await Product.insertMany(sampleProducts());
      process.env.NODE_ENV = 'development';

      // Warm-up cache (cache miss)
      const warmRes = await request(app)
        .get('/api/products')
        .query({ sort: 'price_asc', page: 1, limit: 2 });
      expect(warmRes.status).toBe(200);
      expect(warmRes.body.metrics.cacheHit).toBe(false);
      expect(warmRes.body.products).toHaveLength(2);
      expect(warmRes.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 5,
        totalPages: 3,
      });

      // Cache hit trang 2 và trang 3
      const hitPage2 = await request(app)
        .get('/api/products')
        .query({ sort: 'price_asc', page: 2, limit: 2 });
      expect(hitPage2.status).toBe(200);
      expect(hitPage2.body.metrics.cacheHit).toBe(true);
      expect(hitPage2.body.products).toHaveLength(2);
      expect(hitPage2.body.pagination).toEqual({
        page: 2,
        limit: 2,
        total: 5,
        totalPages: 3,
      });

      const hitAll = await request(app).get('/api/products');
      expect(hitAll.status).toBe(200);
      expect(hitAll.body.metrics.cacheHit).toBe(true);
      expect(hitAll.body.products).toHaveLength(5);
      expect(hitAll.body.pagination).toEqual({
        page: 1,
        limit: 5,
        total: 5,
        totalPages: 1,
      });

      // Unit check queryProductsInMemory với page/limit alias
      const memResult = queryProductsInMemory(sampleProducts(), {
        sort: 'price_asc',
        usePagination: true,
        page: 2,
        limit: 2,
      });
      expect(memResult.products).toHaveLength(2);
      expect(memResult.pagination).toEqual({
        page: 2,
        limit: 2,
        total: 5,
        totalPages: 3,
      });
    });
  });

  describe('Order search, status filter & pagination (User & Admin)', () => {
    test('User tìm kiếm theo mã đơn (full & 6-8 ký tự cuối), tên sản phẩm, lọc status và phân trang trong phạm vi đơn của chính mình', async () => {
      const mouse = await createTestProduct({
        name: 'Chuột Logitech Superlight 2',
        price: 3000000,
        stock: 20,
      });
      const keyboard = await createTestProduct({
        name: 'Bàn phím Wooting 60HE+',
        price: 5000000,
        stock: 20,
      });
      const headset = await createTestProduct({
        name: 'Tai nghe HyperX Cloud III',
        price: 2000000,
        stock: 20,
      });

      const { token: user1Token } = await createTestUser({
        name: 'Nguyễn Văn Một',
        email: 'user1@gaminggear.vn',
        phone: '0901111111',
      });
      const { token: user2Token } = await createTestUser({
        name: 'Trần Thị Hai',
        email: 'user2@gaminggear.vn',
        phone: '0902222222',
      });
      const { token: ownerToken } = await createTestOwner();

      const addr1 = {
        fullName: 'Nguyễn Văn Một',
        phone: '0901111111',
        address: '10 Lê Lợi, Q.1, TP.HCM',
      };
      const addr2 = {
        fullName: 'Trần Thị Hai',
        phone: '0902222222',
        address: '20 Hai Bà Trưng, Q.3, TP.HCM',
      };

      // User 1 tạo 3 đơn
      const o1 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({
          shippingAddress: addr1,
          paymentMethod: 'COD',
          items: [{ productId: mouse._id.toString(), quantity: 1 }],
        });
      const o2 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({
          shippingAddress: addr1,
          paymentMethod: 'Bank',
          items: [{ productId: keyboard._id.toString(), quantity: 1 }],
        });
      const o3 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({
          shippingAddress: addr1,
          paymentMethod: 'COD',
          items: [{ productId: headset._id.toString(), quantity: 1 }],
        });

      // User 2 tạo 1 đơn chứa sản phẩm khác biệt
      const otherOrder = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${user2Token}`)
        .send({
          shippingAddress: addr2,
          paymentMethod: 'Bank',
          items: [{ productId: mouse._id.toString(), quantity: 2 }],
        });

      // Đổi trạng thái đơn o2 sang Completed
      await request(app)
        .patch(`/api/orders/${o2.body.order._id}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'Completed' });

      const o1Id = o1.body.order._id;
      const o1Code = o1.body.order.orderCode;
      const o2Id = o2.body.order._id;
      const otherOrderId = otherOrder.body.order._id;

      // Tìm theo orderCode (không phân biệt hoa thường)
      expect(o1Code).toMatch(/^GG\d{6}$/);
      const byOrderCode = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ search: o1Code.toLowerCase() });
      expect(byOrderCode.status).toBe(200);
      expect(byOrderCode.body.total).toBe(1);
      expect(byOrderCode.body.orders[0]._id).toBe(o1Id);

      // Tìm theo 6 ký tự cuối của _id (không phân biệt hoa thường, có dấu #)
      const suffix6 = `#${o1Id.slice(-6).toUpperCase()}`;
      const bySuffix6 = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ search: suffix6 });
      expect(bySuffix6.status).toBe(200);
      expect(bySuffix6.body.total).toBe(1);
      expect(bySuffix6.body.orders[0]._id).toBe(o1Id);

      // Tìm theo full _id trên route alias /api/orders/my
      const byFullId = await request(app)
        .get('/api/orders/my')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ search: o2Id.toUpperCase() });
      expect(byFullId.status).toBe(200);
      expect(byFullId.body.total).toBe(1);
      expect(byFullId.body.orders[0]._id).toBe(o2Id);

      // Tìm theo tên sản phẩm (không phân biệt hoa thường)
      const byProductName = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ search: 'wooting' });
      expect(byProductName.status).toBe(200);
      expect(byProductName.body.total).toBe(1);
      expect(byProductName.body.orders[0]._id).toBe(o2Id);

      // Không được lộ đơn của user khác dù tìm đúng mã đơn của họ
      const crossUserSearch = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ search: otherOrderId });
      expect(crossUserSearch.status).toBe(200);
      expect(crossUserSearch.body.total).toBe(0);
      expect(crossUserSearch.body.orders).toHaveLength(0);

      // Lọc theo status
      const completedRes = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ status: 'Completed' });
      expect(completedRes.status).toBe(200);
      expect(completedRes.body.total).toBe(1);
      expect(completedRes.body.orders[0]._id).toBe(o2Id);

      // Status không hợp lệ trả 400
      const invalidStatusRes = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ status: 'Invalid' });
      expect(invalidStatusRes.status).toBe(400);

      // Phân trang đơn của user (3 đơn, limit=2)
      const page1 = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ page: 1, limit: 2 });
      expect(page1.status).toBe(200);
      expect(page1.body.count).toBe(2);
      expect(page1.body.total).toBe(3);
      expect(page1.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      const page2 = await request(app)
        .get('/api/orders/my-orders')
        .set('Authorization', `Bearer ${user1Token}`)
        .query({ page: 2, limit: 2 });
      expect(page2.status).toBe(200);
      expect(page2.body.count).toBe(1);
      expect(page2.body.pagination).toEqual({
        page: 2,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      expect(o3.status).toBe(201);
    });

    test('Admin tìm kiếm đơn hàng theo mã đơn (8 ký tự cuối), tên sản phẩm, tên/email/SĐT khách hàng + lọc status + phân trang', async () => {
      const mouse = await createTestProduct({
        name: 'Chuột Razer Viper V3 Pro',
        price: 3500000,
        stock: 20,
      });
      const pad = await createTestProduct({
        name: 'Lót chuột Artisan Zero Soft',
        price: 1500000,
        stock: 20,
      });

      const { token: aliceToken } = await createTestUser({
        name: 'Alice Nguyen',
        email: 'alice.esports@gaminggear.vn',
        phone: '0911222333',
      });
      const { token: bobToken } = await createTestUser({
        name: 'Bob Tran',
        email: 'bob.pro@gaminggear.vn',
        phone: '0988777666',
      });
      const { token: ownerToken } = await createTestOwner();

      const aliceOrder = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          shippingAddress: {
            fullName: 'Alice Receiver',
            phone: '0911222333',
            address: '123 Q.1, TP.HCM',
          },
          paymentMethod: 'COD',
          items: [{ productId: mouse._id.toString(), quantity: 1 }],
        });

      const bobOrder1 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${bobToken}`)
        .send({
          shippingAddress: {
            fullName: 'Bob Receiver',
            phone: '0988777666',
            address: '456 Q.7, TP.HCM',
          },
          paymentMethod: 'Bank',
          items: [{ productId: pad._id.toString(), quantity: 2 }],
        });

      const bobOrder2 = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${bobToken}`)
        .send({
          shippingAddress: {
            fullName: 'Bob Receiver',
            phone: '0988777666',
            address: '456 Q.7, TP.HCM',
          },
          paymentMethod: 'COD',
          items: [{ productId: mouse._id.toString(), quantity: 1 }],
        });

      await request(app)
        .patch(`/api/orders/${bobOrder1.body.order._id}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'Processing' });

      // Tìm theo orderCode (không phân biệt hoa thường) phía Admin
      const aliceCode = aliceOrder.body.order.orderCode;
      expect(aliceCode).toMatch(/^GG\d{6}$/);
      const byOrderCodeAdmin = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ search: `#${aliceCode.toLowerCase()}` });
      expect(byOrderCodeAdmin.status).toBe(200);
      expect(byOrderCodeAdmin.body.total).toBe(1);
      expect(byOrderCodeAdmin.body.orders[0]._id).toBe(aliceOrder.body.order._id);

      // Tìm theo 8 ký tự cuối của mã đơn
      const suffix8 = aliceOrder.body.order._id.slice(-8).toUpperCase();
      const byIdSuffix = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ search: suffix8 });
      expect(byIdSuffix.status).toBe(200);
      expect(byIdSuffix.body.total).toBe(1);
      expect(byIdSuffix.body.orders[0]._id).toBe(aliceOrder.body.order._id);

      // Tìm theo email khách hàng
      const byEmail = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ search: 'alice.esports@gaminggear.vn' });
      expect(byEmail.status).toBe(200);
      expect(byEmail.body.total).toBe(1);
      expect(byEmail.body.orders[0].user.email).toBe('alice.esports@gaminggear.vn');

      // Tìm theo tên khách hàng
      const byCustomerName = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ search: 'Bob Tran' });
      expect(byCustomerName.status).toBe(200);
      expect(byCustomerName.body.total).toBe(2);

      // Tìm theo SĐT khách hàng + lọc status
      const byPhoneAndStatus = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ search: '0988777666', status: 'Processing' });
      expect(byPhoneAndStatus.status).toBe(200);
      expect(byPhoneAndStatus.body.total).toBe(1);
      expect(byPhoneAndStatus.body.orders[0]._id).toBe(bobOrder1.body.order._id);

      // Tìm theo tên sản phẩm + phân trang
      const byProductPaged = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ search: 'Viper V3', page: 1, limit: 1 });
      expect(byProductPaged.status).toBe(200);
      expect(byProductPaged.body.count).toBe(1);
      expect(byProductPaged.body.total).toBe(2);
      expect(byProductPaged.body.pagination).toEqual({
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });

      // Không truyền page/limit -> trả đủ + metadata pagination
      const allOrders = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(allOrders.status).toBe(200);
      expect(allOrders.body.total).toBe(3);
      expect(allOrders.body.pagination).toEqual({
        page: 1,
        limit: 3,
        total: 3,
        totalPages: 1,
      });

      // Truyền page=1 không truyền limit -> mặc định limit=10
      const defaultLimitOrders = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ page: 1 });
      expect(defaultLimitOrders.status).toBe(200);
      expect(defaultLimitOrders.body.pagination).toEqual({
        page: 1,
        limit: 10,
        total: 3,
        totalPages: 1,
      });

      expect(bobOrder2.status).toBe(201);
    });
  });

  describe('GET /api/orders/:id (Order Detail & Anti-IDOR)', () => {
    test('Owner xem được mọi đơn (200), chính chủ xem được đơn của mình (200), user khác bị chặn 403, ID lỗi 400/404, chưa đăng nhập 401', async () => {
      const product = await createTestProduct({
        name: 'Chuột Lamzu Maya X',
        brand: 'Lamzu',
        category: 'Chuột',
        price: 2790000,
        stock: 10,
      });
      const { user: customer1, token: customer1Token } = await createTestUser({
        name: 'Chính Chủ Đơn',
        email: 'owner.order@gaminggear.vn',
      });
      const { token: customer2Token } = await createTestUser({
        name: 'Người Lạ IDOR',
        email: 'attacker@gaminggear.vn',
      });
      const { token: ownerToken } = await createTestOwner();

      const createRes = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({
          shippingAddress: {
            fullName: 'Chính Chủ Đơn',
            phone: '0909123456',
            address: '100 Điện Biên Phủ, Q.Bình Thạnh, TP.HCM',
          },
          paymentMethod: 'COD',
          items: [{ productId: product._id.toString(), quantity: 2 }],
        });
      expect(createRes.status).toBe(201);
      const orderId = createRes.body.order._id;

      // Chưa đăng nhập -> 401
      const unauthRes = await request(app).get(`/api/orders/${orderId}`);
      expect(unauthRes.status).toBe(401);

      // Chính chủ -> 200 kèm populate user & items.product
      const selfRes = await request(app)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${customer1Token}`);
      expect(selfRes.status).toBe(200);
      expect(selfRes.body.success).toBe(true);
      expect(selfRes.body.order._id).toBe(orderId);
      expect(selfRes.body.order.user._id).toBe(customer1._id.toString());
      expect(selfRes.body.order.user.name).toBe('Chính Chủ Đơn');
      expect(selfRes.body.order.user.email).toBe('owner.order@gaminggear.vn');
      expect(selfRes.body.order.user.password).toBeUndefined();
      expect(selfRes.body.order.items).toHaveLength(1);
      expect(selfRes.body.order.items[0].product._id).toBe(product._id.toString());
      expect(selfRes.body.order.items[0].product.brand).toBe('Lamzu');

      // Owner xem đơn của Customer -> 200
      const ownerRes = await request(app)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerRes.status).toBe(200);
      expect(ownerRes.body.order._id).toBe(orderId);
      expect(ownerRes.body.order.user.email).toBe('owner.order@gaminggear.vn');

      // Customer khác truy cập đơn (IDOR) -> 403
      const idorRes = await request(app)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${customer2Token}`);
      expect(idorRes.status).toBe(403);
      expect(idorRes.body.success).toBe(false);

      // ID sai định dạng -> 400
      const invalidIdRes = await request(app)
        .get('/api/orders/not-a-valid-object-id')
        .set('Authorization', `Bearer ${customer1Token}`);
      expect(invalidIdRes.status).toBe(400);

      // ID hợp lệ nhưng không tồn tại -> 404
      const notFoundRes = await request(app)
        .get('/api/orders/65f000000000000000000099')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(notFoundRes.status).toBe(404);
    });
  });

  describe('GET /api/users pagination & search (Admin)', () => {
    test('Phân trang danh sách khách hàng kết hợp search theo tên/email an toàn regex', async () => {
      const { token: ownerToken } = await createTestOwner({
        name: 'Admin Root',
        email: 'admin.root@gaminggear.vn',
      });

      await createTestUser({ name: 'Gamer Alpha', email: 'alpha+1@gaminggear.vn' });
      await createTestUser({ name: 'Gamer Beta', email: 'beta@gaminggear.vn' });
      await createTestUser({ name: 'Gamer Gamma', email: 'gamma@gaminggear.vn' });

      // Không truyền page/limit -> trả đủ + pagination metadata
      const allUsersRes = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ role: 'Customer' });
      expect(allUsersRes.status).toBe(200);
      expect(allUsersRes.body.count).toBe(3);
      expect(allUsersRes.body.total).toBe(3);
      expect(allUsersRes.body.pagination).toEqual({
        page: 1,
        limit: 3,
        total: 3,
        totalPages: 1,
      });

      // Phân trang page=1, limit=2 và page=2, limit=2
      const page1 = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ role: 'Customer', page: 1, limit: 2 });
      expect(page1.status).toBe(200);
      expect(page1.body.count).toBe(2);
      expect(page1.body.total).toBe(3);
      expect(page1.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(page1.body.users.every((u) => u.password === undefined)).toBe(true);

      const page2 = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ role: 'Customer', page: 2, limit: 2 });
      expect(page2.status).toBe(200);
      expect(page2.body.count).toBe(1);
      expect(page2.body.pagination).toEqual({
        page: 2,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      // Tìm kiếm email có ký tự regex đặc biệt '+' và phân trang
      const searchRes = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .query({ search: 'alpha+1@', page: 1, limit: 5 });
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.count).toBe(1);
      expect(searchRes.body.users[0].name).toBe('Gamer Alpha');
      expect(searchRes.body.pagination).toEqual({
        page: 1,
        limit: 5,
        total: 1,
        totalPages: 1,
      });
    });
  });
});
