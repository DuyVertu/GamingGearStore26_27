import request from 'supertest';
import app from '../src/app.js';
import User from '../src/models/User.js';
import { connectTestDb, clearTestDb, closeTestDb } from './setup/testDb.js';
import { createTestUser, createTestProduct } from './setup/fixtures.js';

describe('Scenario 3: Cart Merge & Wishlist (KPI 4)', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  test('Merge giỏ hàng Guest từ LocalStorage khi đăng nhập: cộng dồn và giới hạn không vượt tồn kho, bỏ qua hàng stock = 0', async () => {
    const productA = await createTestProduct({ name: 'Mouse A', stock: 4 });
    const productB = await createTestProduct({ name: 'Keyboard B', stock: 10 });
    const productOutOfStock = await createTestProduct({ name: 'Pad Out', stock: 0 });

    const { user, token } = await createTestUser();
    // Giả lập user đã có sẵn 2 Mouse A trong DB trước khi login
    await User.findByIdAndUpdate(user._id, {
      cart: [{ product: productA._id, quantity: 2 }],
    });

    // Giả lập Guest cart từ LocalStorage: Mouse A (+5 => tổng 7 nhưng stock chỉ 4 => cap về 4),
    // Keyboard B (+3 => 3), Pad Out (stock 0 => loại bỏ)
    const mergeRes = await request(app)
      .post('/api/users/cart/merge')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [
          { productId: productA._id.toString(), quantity: 5 },
          { product: productB._id.toString(), qty: 3 },
          { productId: productOutOfStock._id.toString(), quantity: 2 },
          { productId: 'invalid-id', quantity: 1 },
        ],
      });

    expect(mergeRes.status).toBe(200);
    expect(mergeRes.body.success).toBe(true);
    expect(mergeRes.body.cart).toHaveLength(2);

    const itemA = mergeRes.body.cart.find(
      (i) => i.product._id === productA._id.toString()
    );
    const itemB = mergeRes.body.cart.find(
      (i) => i.product._id === productB._id.toString()
    );

    expect(itemA.quantity).toBe(4); // Không vượt quá tồn kho (4)
    expect(itemB.quantity).toBe(3);

    // Kiểm tra GET /api/users/cart đồng bộ đúng
    const getCartRes = await request(app)
      .get('/api/users/cart')
      .set('Authorization', `Bearer ${token}`);
    expect(getCartRes.status).toBe(200);
    expect(getCartRes.body.cart).toHaveLength(2);

    // Payload sai không phải mảng -> 400
    const badMergeRes = await request(app)
      .post('/api/users/cart/merge')
      .set('Authorization', `Bearer ${token}`)
      .send({ items: 'not-an-array' });
    expect(badMergeRes.status).toBe(400);
  });

  test('Cập nhật giỏ hàng (single item & bulk items): thêm/sửa/xóa và chặn vượt tồn kho', async () => {
    const productA = await createTestProduct({ name: 'Mouse A', stock: 3 });
    const productZero = await createTestProduct({ name: 'Mouse Zero', stock: 0 });
    const { token } = await createTestUser();

    // Thêm sản phẩm hợp lệ
    const addRes = await request(app)
      .put('/api/users/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: productA._id.toString(), quantity: 2 });
    expect(addRes.status).toBe(200);
    expect(addRes.body.cart).toHaveLength(1);
    expect(addRes.body.cart[0].quantity).toBe(2);

    // Cập nhật vượt tồn kho -> 400
    const overStockRes = await request(app)
      .put('/api/users/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: productA._id.toString(), quantity: 5 });
    expect(overStockRes.status).toBe(400);

    // Sản phẩm hết hàng -> 400
    const zeroStockRes = await request(app)
      .put('/api/users/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: productZero._id.toString(), quantity: 1 });
    expect(zeroStockRes.status).toBe(400);

    // Bulk update bằng mảng items
    const bulkRes = await request(app)
      .put('/api/users/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ productId: productA._id.toString(), quantity: 3 }],
      });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.cart[0].quantity).toBe(3);

    // Bulk update vượt tồn kho -> 400
    const bulkOverRes = await request(app)
      .put('/api/users/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [{ productId: productA._id.toString(), quantity: 9 }],
      });
    expect(bulkOverRes.status).toBe(400);

    // Đặt quantity = 0 để xóa khỏi giỏ
    const removeRes = await request(app)
      .put('/api/users/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: productA._id.toString(), quantity: 0 });
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.cart).toHaveLength(0);
  });

  test('Toggle Wishlist: thêm -> kiểm tra danh sách -> gỡ bỏ, và xử lý lỗi productId', async () => {
    const product = await createTestProduct({ name: 'Wooting 60HE+' });
    const { token } = await createTestUser();

    // Lần 1: Thêm vào wishlist
    const addRes = await request(app)
      .post(`/api/users/wishlist/${product._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(addRes.status).toBe(200);
    expect(addRes.body.action).toBe('added');
    expect(addRes.body.isWishlisted).toBe(true);
    expect(addRes.body.wishlist).toHaveLength(1);

    // GET wishlist
    const getRes = await request(app)
      .get('/api/users/wishlist')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.wishlist).toHaveLength(1);
    expect(getRes.body.wishlist[0]._id).toBe(product._id.toString());

    // Lần 2: Xóa khỏi wishlist
    const removeRes = await request(app)
      .post(`/api/users/wishlist/${product._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.action).toBe('removed');
    expect(removeRes.body.isWishlisted).toBe(false);
    expect(removeRes.body.wishlist).toHaveLength(0);

    // ID không hợp lệ (400) & không tồn tại (404)
    const badIdRes = await request(app)
      .post('/api/users/wishlist/not-an-objectid')
      .set('Authorization', `Bearer ${token}`);
    expect(badIdRes.status).toBe(400);

    const notFoundRes = await request(app)
      .post('/api/users/wishlist/65f000000000000000000099')
      .set('Authorization', `Bearer ${token}`);
    expect(notFoundRes.status).toBe(404);
  });
});
