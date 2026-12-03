import jwt from 'jsonwebtoken';
import User from '../../src/models/User.js';
import Product from '../../src/models/Product.js';

export const signTestToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

export const createTestUser = async (overrides = {}) => {
  const user = await User.create({
    name: 'Nguyễn Văn Gamer',
    email: `customer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@gaminggear.vn`,
    password: 'Password123',
    phone: '0987654321',
    address: '123 Nguyễn Trãi, Q.1, TP.HCM',
    role: 'Customer',
    isLocked: false,
    ...overrides,
  });

  const token = signTestToken(user);
  return { user, token };
};

export const createTestOwner = async (overrides = {}) =>
  createTestUser({
    name: 'Admin GamingGear',
    email: `owner_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@gaminggear.vn`,
    role: 'Owner',
    ...overrides,
  });

export const sampleProducts = () => [
  {
    name: 'Chuột Logitech G Pro X Superlight 2 Wireless',
    brand: 'Logitech',
    category: 'Chuột',
    price: 3290000,
    originalPrice: 3890000,
    stock: 10,
    images: ['https://example.com/gpx2.jpg'],
    description: 'Chuột gaming siêu nhẹ 60g chuẩn Esports.',
    specs: {
      switchType: 'Lightforce Hybrid Optical',
      sensor: 'HERO 2',
      dpi: '32,000 DPI',
      pollingRate: '4000Hz',
      connection: 'Lightspeed Wireless / Type-C',
    },
  },
  {
    name: 'Chuột Razer DeathAdder V3 Pro',
    brand: 'Razer',
    category: 'Chuột',
    price: 3690000,
    originalPrice: 4390000,
    stock: 5,
    images: ['https://example.com/dav3.jpg'],
    description: 'Chuột công thái học siêu nhẹ.',
    specs: {
      switchType: 'Razer Optical Gen-3',
      sensor: 'Focus Pro 30K',
      dpi: '30,000 DPI',
      pollingRate: '4000Hz',
      connection: 'HyperSpeed Wireless / Type-C',
    },
  },
  {
    name: 'Bàn phím cơ Akko MOD007B HE PC Tokyo',
    brand: 'Akko',
    category: 'Bàn phím',
    price: 3190000,
    originalPrice: 3590000,
    stock: 8,
    images: ['https://example.com/akko.jpg'],
    description: 'Bàn phím cơ từ tính Hall Effect hỗ trợ Rapid Trigger.',
    specs: {
      switchType: 'Kailh Sakura Pink Magnetic',
      sensor: 'Hall Effect Sensor',
      dpi: 'N/A',
      pollingRate: '8000Hz',
      connection: 'Tri-mode',
    },
  },
  {
    name: 'Bàn phím cơ Wooting 60HE+ Magnetic Switch',
    brand: 'Wooting',
    category: 'Bàn phím',
    price: 5490000,
    originalPrice: 5990000,
    stock: 0,
    images: ['https://example.com/wooting.jpg'],
    description: 'Bàn phím Rapid Trigger chuyên FPS.',
    specs: {
      switchType: 'Lekker Linear60',
      sensor: 'Hall Effect Magnetic',
      dpi: 'N/A',
      pollingRate: '1000Hz',
      connection: 'USB Type-C',
    },
  },
  {
    name: 'Chuột Logitech G304 Lightspeed',
    brand: 'Logitech',
    category: 'Chuột',
    price: 890000,
    originalPrice: 1090000,
    stock: 20,
    images: ['https://example.com/g304.jpg'],
    description: 'Chuột không dây quốc dân.',
    specs: {
      switchType: 'Omron Mechanical',
      sensor: 'HERO',
      dpi: '12,000 DPI',
      pollingRate: '1000Hz',
      connection: 'Lightspeed Wireless',
    },
  },
];

export const createTestProduct = async (overrides = {}) =>
  Product.create({
    name: 'Chuột Logitech G Pro X Superlight 2',
    brand: 'Logitech',
    category: 'Chuột',
    price: 3290000,
    originalPrice: 3890000,
    stock: 10,
    images: ['https://example.com/mouse.jpg'],
    description: 'Mô tả sản phẩm test',
    specs: {
      switchType: 'Lightforce Hybrid Optical',
      sensor: 'HERO 2',
      dpi: '32,000 DPI',
      pollingRate: '4000Hz',
      connection: 'Lightspeed Wireless',
    },
    ...overrides,
  });
