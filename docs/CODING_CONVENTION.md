# Quy Ước Mã Nguồn & Tiêu Chuẩn Kỹ Thuật (Coding Convention)

Tài liệu này mô tả các quy ước mã nguồn, cấu trúc dự án, quy tắc phân tích tĩnh (ESLint), chuẩn REST API, quản lý biến môi trường và quy ước Git đang được áp dụng thực tế trong hệ thống **Gaming Gear Store** (`server/` và `client/`).

---

## 1. Tổng quan công nghệ & Chuẩn Module

- Cả hai thư mục `server/` và `client/` đều cấu hình `"type": "module"` trong `package.json`, sử dụng **ES Modules** (`import` / `export`) thay cho CommonJS (`require` / `module.exports`).
- **Backend (`server/`)**: Node.js, Express 5, Mongoose 9 (MongoDB), JSON Web Token (`jsonwebtoken`), `bcryptjs`, Jest 30 + Supertest + `mongodb-memory-server`.
- **Frontend (`client/`)**: React 19 (Automatic JSX Runtime — không cần `import React` khi không gọi trực tiếp API của `React`), Vite 8, React Router DOM 7, Zustand 5, Axios, Tailwind CSS 3, Lucide React, Recharts.

---

## 2. Cấu trúc thư mục thực tế

```text
TLCN_26_27/
├── server/                       # Backend REST API (Node.js + Express + MongoDB)
│   ├── eslint.config.js          # Cấu hình ESLint Flat Config (ESM + Node + Jest)
│   ├── jest.config.js            # Cấu hình Jest & phạm vi đo coverage
│   ├── package.json
│   ├── src/
│   │   ├── app.js                # Khởi tạo Express app, CORS, parser, mount routes & error middleware
│   │   ├── server.js             # Entry point: nạp .env, kết nối DB, warm-up cache, lắng nghe PORT
│   │   ├── seed.js               # Script khởi tạo dữ liệu mẫu
│   │   ├── config/               # Kết nối hạ tầng (db.js)
│   │   ├── controllers/          # Xử lý nghiệp vụ theo tài nguyên (*Controller.js)
│   │   ├── middlewares/          # Xác thực/phân quyền (authMiddleware.js), xử lý lỗi (errorMiddleware.js)
│   │   ├── models/               # Mongoose Schema & Model (User.js, Product.js, Order.js)
│   │   ├── routes/               # Định nghĩa endpoint Express (*Routes.js)
│   │   └── utils/                # Tiện ích dùng chung (productCache.js)
│   └── tests/                    # Kiểm thử tích hợp & đơn vị (*.test.js)
│       └── setup/                # Thiết lập DB bộ nhớ tạm & fixtures (testDb.js, fixtures.js)
│
├── client/                       # Frontend SPA (React + Vite + Tailwind CSS)
│   ├── eslint.config.js          # Cấu hình ESLint Flat Config (React Hooks + React Refresh + JSX)
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── package.json
│   └── src/
│       ├── main.jsx              # Entry point gắn React root
│       ├── App.jsx               # Cấu hình Router và Layout chính
│       ├── assets/               # Hình ảnh tĩnh
│       ├── components/           # Thành phần UI tái sử dụng (Navbar.jsx, Footer.jsx, ProductCard.jsx)
│       ├── pages/                # Các trang theo route (*Page.jsx, AdminDashboard.jsx)
│       ├── store/                # Trạng thái toàn cục Zustand (useStore.js)
│       ├── utils/                # Axios instance, interceptor & helper (api.js)
│       └── data/                 # Dữ liệu mẫu fallback (mockProducts.js)
│
└── docs/
    ├── CODING_CONVENTION.md      # Tài liệu quy ước mã nguồn này
    └── reports/                  # Báo cáo phân tích tĩnh ESLint nguyên văn
        ├── eslint-server.txt
        └── eslint-client.txt
```

**Nguyên tắc tách lớp:**
- `server/src/app.js` tách biệt khỏi `server/src/server.js` để Supertest có thể import trực tiếp `app` khi chạy kiểm thử mà không mở cổng TCP thật.
- Mọi lời gọi HTTP từ Frontend đều đi qua instance `api` trong `client/src/utils/api.js` (tự gắn `Authorization: Bearer <token>` và xử lý tự động đăng xuất khi nhận `401` hoặc tài khoản bị khóa `403`).

---

## 3. Quy ước đặt tên (Naming Convention)

| Đối tượng | Quy tắc | Ví dụ thực tế trong dự án |
| :--- | :--- | :--- |
| **Biến cục bộ, tham số, hàm** | `camelCase` | `parsedPrice`, `getProducts`, `invalidateProductCache`, `formatVND`, `handleSearchChange` |
| **Hằng số cấp module** | `UPPER_SNAKE_CASE` | `CACHE_TTL_MS`, `MAX_CACHED_PRODUCTS`, `SPEC_KEYS`, `SORT_MAP`, `API_BASE_URL`, `STORE_KEY` |
| **Biến boolean** | Tiền tố `is`, `has`, `use`, `in` | `isLocked`, `isOwner`, `isProductCacheEnabled`, `inStock`, `usePagination`, `isWishlisted` |
| **Tham số không sử dụng bắt buộc về chữ ký** | Tiền tố `_` | `errorHandler = (err, req, res, _next) => { ... }` |
| **React Component & tên file Component/Page** | `PascalCase` (`.jsx`) | `Navbar.jsx`, `ProductCard.jsx`, `CatalogPage.jsx`, `AdminDashboard.jsx` |
| **Custom Hook / Zustand Store** | Tiền tố `use` (`camelCase`) | `useStore.js` (`export const useStore = ...`) |
| **Mongoose Model & tên file Model** | `PascalCase`, số ít (`.js`) | `User.js`, `Product.js`, `Order.js` |
| **Controller / Route / Middleware / Util (Server)** | `camelCase` + hậu tố vai trò | `productController.js`, `orderRoutes.js`, `authMiddleware.js`, `productCache.js` |
| **Tệp kiểm thử (Server)** | `camelCase` + `.test.js` | `auth.test.js`, `checkout.test.js`, `productCache.test.js` |
| **Biến môi trường** | `UPPER_SNAKE_CASE` (Client thêm tiền tố `VITE_`) | `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, `VITE_API_URL` |

**Lưu ý khi viết mã JavaScript/JSX:**
- Luôn dùng `const` mặc định, chỉ dùng `let` khi biến thực sự cần gán lại; tuyệt đối không dùng `var`.
- Luôn dùng so sánh chặt `===` và `!==` thay vì `==` và `!=`.
- Import ở Backend phải ghi đầy đủ phần mở rộng `.js` theo chuẩn ES Modules của Node.js (ví dụ: `import Product from '../models/Product.js';`).

---

## 4. Quy tắc Phân tích tĩnh (ESLint)

Dự án sử dụng **ESLint v10 Flat Config** cho cả Backend và Frontend.

### 4.1. Cấu hình `server/eslint.config.js`
- **Lệnh kiểm tra:** `npm run lint` (`eslint src tests`) trong thư mục `server/`.
- **Môi trường:** `ecmaVersion: 'latest'`, `sourceType: 'module'`, `globals.node` cho toàn bộ `src/` và `tests/`, bổ sung `globals.jest` cho `tests/**/*.js`.
- **Phạm vi loại trừ:** `node_modules/**`, `coverage/**`.
- **Bộ quy tắc đang bật:**
  - `js.configs.recommended` (từ `@eslint/js`): chặn biến chưa khai báo (`no-undef`), lỗi cú pháp, biến không dùng, nhánh code trùng lặp, v.v.
  - `no-unused-vars`: mức `error`, chỉ cho phép bỏ qua tham số/lỗi `catch` bắt đầu bằng `_` (`argsIgnorePattern: '^_'`, `caughtErrorsIgnorePattern: '^_'`).
  - `eqeqeq`: `['error', 'always']` — bắt buộc so sánh nghiêm ngặt `===` / `!==`.
  - `no-var`: `error` — cấm dùng `var`.
  - `prefer-const`: `warn` — ưu tiên `const` cho biến không gán lại.

### 4.2. Cấu hình `client/eslint.config.js`
- **Lệnh kiểm tra:** `npm run lint` (`eslint src`) trong thư mục `client/`.
- **Môi trường:** `globals.browser`, bật `parserOptions: { ecmaFeatures: { jsx: true } }`.
- **Phạm vi loại trừ:** `dist`.
- **Bộ quy tắc đang bật:**
  - `js.configs.recommended` (từ `@eslint/js`).
  - `reactHooks.configs.flat.recommended` (từ `eslint-plugin-react-hooks`): kiểm tra Rules of Hooks và dependency array của `useEffect`/`useMemo`/`useCallback`.
  - `reactRefresh.configs.vite` (từ `eslint-plugin-react-refresh`): đảm bảo HMR của Vite hoạt động ổn định.

### 4.3. Nguyên tắc xử lý lỗi ESLint trên CI
- Mọi `error` phải được sửa triệt để trong mã nguồn trước khi merge/đẩy lên CI (exit code phải bằng `0`).
- **Không** dùng `eslint-disable` tràn lan hay hạ mức các rule lõi để che giấu lỗi.
- Kết quả chạy ESLint mới nhất được lưu nguyên văn tại `docs/reports/eslint-server.txt` và `docs/reports/eslint-client.txt`.

---

## 5. Chuẩn thiết kế REST API

### 5.1. Quy ước đường dẫn (Endpoint)
Tất cả endpoint đều đặt dưới tiền tố `/api/<resource>` theo danh từ số nhiều dạng `kebab-case`:
- Health check: `GET /api/health`
- Xác thực & hồ sơ (`/api/auth`): `POST /register`, `POST /login`, `GET /profile`, `PUT /profile`, `PUT /change-password`
- Sản phẩm (`/api/products`): `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`
- Người dùng, Giỏ hàng & Yêu thích (`/api/users`): `GET /wishlist`, `POST /wishlist/:productId`, `GET /cart`, `POST /cart/merge`, `PUT /cart`, `GET /`, `PATCH /:id/lock`
- Đơn hàng & Thống kê (`/api/orders`): `POST /`, `GET /my-orders`, `GET /stats`, `GET /`, `PATCH /:id/status`

### 5.2. HTTP Status Code & Cấu trúc JSON phản hồi
- **Thành công:**
  - `200 OK`: Đọc, cập nhật, xóa, hoặc thao tác đồng bộ thành công.
  - `201 Created`: Tạo tài nguyên mới thành công (đăng ký, tạo sản phẩm, đặt đơn hàng).
  - Định dạng JSON thống nhất có cờ `success: true`, tùy chọn `message`, trường dữ liệu chính (`user`, `product`, `products`, `order`, `orders`, `cart`, `wishlist`, ...) và `metrics` (nếu đo hiệu năng như `dbTimeMs`, `cacheHit`):
    ```json
    {
      "success": true,
      "products": [],
      "total": 0,
      "metrics": { "dbTimeMs": 1.25, "cacheHit": true }
    }
    ```
- **Lỗi (xử lý tập trung tại `errorMiddleware.js`):**
  - `400 Bad Request`: Dữ liệu đầu vào không hợp lệ, `ObjectId` sai định dạng (`CastError`), lỗi schema (`ValidationError`).
  - `401 Unauthorized`: Thiếu token, token không hợp lệ hoặc hết hạn.
  - `403 Forbidden`: Không đủ quyền (`isOwner`) hoặc tài khoản đã bị khóa (`isLocked`).
  - `404 Not Found`: Không tìm thấy đường dẫn hoặc tài nguyên.
  - `409 Conflict`: Trùng khóa duy nhất MongoDB (`code === 11000`, ví dụ email đã tồn tại).
  - `500 Internal Server Error`: Lỗi máy chủ không lường trước.
  - Định dạng JSON lỗi thống nhất:
    ```json
    {
      "success": false,
      "message": "Thông báo lỗi tiếng Việt rõ ràng cho người dùng"
    }
    ```
    *(Trường `stack` chỉ được đính kèm khi `NODE_ENV === 'development'`.)*

### 5.3. Xác thực, phân quyền & Cache
- Xác thực qua header `Authorization: Bearer <JWT>`.
- Bảo vệ tuyến bằng chuỗi middleware `protect` (đã đăng nhập & không bị khóa) và `isOwner` (vai trò `Owner`).
- Truy vấn danh mục `GET /api/products` sử dụng snapshot cache trong RAM (`productCache.js`, TTL `30_000 ms`, tối đa `5000` sản phẩm) ở môi trường chạy thật và tự động gọi `invalidateProductCache()` sau mọi thao tác ghi (`createProduct`, `updateProduct`, `deleteProduct`, và các thao tác thay đổi tồn kho).

---

## 6. Quản lý biến môi trường (`.env`)

- **Bảo mật:** Các tệp `.env`, `server/.env`, `client/.env` đều đã được liệt kê trong `.gitignore` và **tuyệt đối không** được commit lên kho Git.
- **Biến môi trường Backend (`server/.env`):**
  - `PORT`: Cổng lắng nghe HTTP của Express (mặc định `5000`).
  - `NODE_ENV`: Môi trường thực thi (`development`, `production`, `test`).
  - `MONGO_URI`: Chuỗi kết nối MongoDB (bắt buộc).
  - `JWT_SECRET`: Khóa bí mật ký/xác thực JWT (bắt buộc).
  - `JWT_EXPIRES_IN`: Thời hạn hiệu lực của JWT (ví dụ `7d`, `1d`).
  - `CLIENT_URL`: Origin được phép gọi CORS từ Frontend (ví dụ `http://localhost:5173`).
- **Biến môi trường Frontend (`client/.env`):**
  - `VITE_API_URL`: URL gốc của Backend API (mặc định `http://localhost:5000/api`). Mọi biến công khai cho trình duyệt trong Vite bắt buộc có tiền tố `VITE_`; không lưu khóa bí mật vào biến `VITE_*`.
- **Tách biệt môi trường kiểm thử:** Khi chạy `npm test` ở `server/`, `tests/setup/testDb.js` thiết lập `NODE_ENV = 'test'`, dùng `MongoMemoryServer` độc lập và `productCache.js` tự động tắt cache mặc định để tránh ảnh hưởng dữ liệu giữa các test case.

---

## 7. Kiểm thử & Độ phủ mã nguồn (Test Coverage)

- **Lệnh chạy kiểm thử Backend:** `npm test` trong thư mục `server/` (`node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --coverage --forceExit`).
- **Phạm vi đo coverage (`server/jest.config.js`):** `src/app.js`, `src/controllers/**/*.js`, `src/middlewares/**/*.js`, `src/models/**/*.js`, `src/routes/**/*.js`, `src/utils/**/*.js`.
- **Tiêu chuẩn đạt:**
  - **100%** test suite và test case pass.
  - Tổng **Line Coverage >= 70%**.
  - Các bài test kiểm tra cơ chế cache (như `tests/productCache.test.js`) phải khôi phục lại `NODE_ENV` và gọi `invalidateProductCache()` trong `afterEach` / `afterAll` để bảo toàn tính cô lập môi trường test.

---

## 8. Quy ước Commit Git (Conventional Commits)

Mọi commit tuân theo chuẩn **Conventional Commits**:

```text
<type>(<scope>): <mô tả ngắn gọn, rõ ý>
```

Trong đó `<scope>` là tùy chọn (`server`, `client`, `docs`, `tests`, `ci`, ...) và `<type>` gồm các loại chính:

| Type | Mục đích sử dụng |
| :--- | :--- |
| `feat` | Thêm tính năng hoặc endpoint mới |
| `fix` | Sửa lỗi chức năng hoặc lỗi phân tích tĩnh |
| `refactor` | Tái cấu trúc mã nguồn không làm thay đổi hành vi |
| `perf` | Tối ưu hiệu năng (ví dụ cache, đánh chỉ mục MongoDB) |
| `test` | Bổ sung hoặc cập nhật kiểm thử đơn vị/tích hợp |
| `docs` | Cập nhật tài liệu (`README.md`, `CODING_CONVENTION.md`, báo cáo) |
| `chore` | Cấu hình công cụ, phụ thuộc, `.gitignore`, ESLint, script |
| `style` | Chỉnh định dạng mã (khoảng trắng, dấu chấm phẩy) không đổi logic |

**Ví dụ chuẩn theo lịch sử dự án:**
- `feat(server): hoàn thiện Backend API, đánh chỉ mục MongoDB và đạt 85.73% độ phủ kiểm thử`
- `chore(lint): cấu hình ESLint Flat Config cho server và client`
- `test(server): bổ sung test case kiểm tra cache hit và invalidateProductCache`
- `docs: bổ sung tài liệu CODING_CONVENTION.md và báo cáo ESLint`
