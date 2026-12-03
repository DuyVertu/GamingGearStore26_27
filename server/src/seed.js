import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import Product from './models/Product.js';
import User from './models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const seedProducts = [
  {
    name: 'Chuột Logitech G Pro X Superlight 2 Wireless',
    brand: 'Logitech',
    category: 'Chuột',
    price: 3290000,
    originalPrice: 3890000,
    stock: 15,
    images: [
      'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Chuột gaming không dây siêu nhẹ 60g trang bị cảm biến HERO 2 32,000 DPI, switch quang cơ Lightforce và tần số quét 4000Hz chuẩn Esports.',
    specs: {
      switchType: 'Lightforce Hybrid Optical',
      sensor: 'HERO 2',
      dpi: '32,000 DPI',
      pollingRate: '4000Hz',
      connection: 'Lightspeed Wireless / Type-C',
    },
  },
  {
    name: 'Chuột Razer DeathAdder V3 Pro Faker Edition',
    brand: 'Razer',
    category: 'Chuột',
    price: 3690000,
    originalPrice: 4390000,
    stock: 8,
    images: [
      'https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Phiên bản đặc biệt hợp tác cùng Faker, thiết kế công thái học siêu nhẹ kết hợp cảm biến Focus Pro 30K và switch quang học Razer Gen-3.',
    specs: {
      switchType: 'Razer Optical Gen-3',
      sensor: 'Focus Pro 30K',
      dpi: '30,000 DPI',
      pollingRate: '4000Hz',
      connection: 'HyperSpeed Wireless / Type-C',
    },
  },
  {
    name: 'Bàn phím cơ Wooting 60HE+ Magnetic Switch',
    brand: 'Wooting',
    category: 'Bàn phím',
    price: 5490000,
    originalPrice: 5990000,
    stock: 0,
    images: [
      'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Bàn phím cơ từ tính Hall Effect hỗ trợ Rapid Trigger, tùy chỉnh điểm nhận phím siêu nhạy từ 0.1mm chuyên dụng cho game FPS cạnh tranh.',
    specs: {
      switchType: 'Lekker Linear60 (Rapid Trigger)',
      sensor: 'Hall Effect Magnetic',
      dpi: 'N/A (0.1mm Actuation)',
      pollingRate: '1000Hz',
      connection: 'USB Type-C Detachable',
    },
  },
  {
    name: 'Bàn phím cơ ASUS ROG Azoth 75% Wireless OLED',
    brand: 'ASUS',
    category: 'Bàn phím',
    price: 5890000,
    originalPrice: 6990000,
    stock: 6,
    images: [
      'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Bàn phím cơ custom layout 75% tích hợp màn hình OLED, gasket mount êm ái, hot-swap và kết nối 3 chế độ linh hoạt.',
    specs: {
      switchType: 'ROG NX Snow Linear (Hot-swap)',
      sensor: 'N/A',
      dpi: 'N/A',
      pollingRate: '1000Hz',
      connection: 'Tri-mode (2.4GHz / Bluetooth / Wired)',
    },
  },
  {
    name: 'Bàn phím cơ Akko MOD007B HE PC Tokyo',
    brand: 'Akko',
    category: 'Bàn phím',
    price: 3190000,
    originalPrice: 3590000,
    stock: 12,
    images: [
      'https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Bàn phím cơ từ tính Hall Effect thiết kế chủ đề Tokyo, hỗ trợ Rapid Trigger cùng polling rate 8000Hz ở chế độ có dây.',
    specs: {
      switchType: 'Kailh Sakura Pink Magnetic',
      sensor: 'Hall Effect Sensor',
      dpi: 'N/A',
      pollingRate: '8000Hz (Wired)',
      connection: 'Tri-mode (2.4GHz / Bluetooth / Type-C)',
    },
  },
  {
    name: 'Tai nghe HyperX Cloud III Wireless Gaming',
    brand: 'HyperX',
    category: 'Tai nghe',
    price: 3490000,
    originalPrice: 3990000,
    stock: 20,
    images: [
      'https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Tai nghe gaming không dây thời lượng pin lên đến 120 giờ, driver nghiêng 53mm hỗ trợ âm thanh không gian DTS:X sắc nét.',
    specs: {
      switchType: 'Tactile Mute Mic Control',
      sensor: 'Driver 53mm Angled DTS:X',
      dpi: '10Hz - 21kHz',
      pollingRate: '1000Hz Low-Latency',
      connection: '2.4GHz Wireless USB-C / USB-A',
    },
  },
  {
    name: 'Tai nghe Razer BlackShark V2 Pro 2023 Edition',
    brand: 'Razer',
    category: 'Tai nghe',
    price: 4290000,
    originalPrice: 4890000,
    stock: 10,
    images: [
      'https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Tai nghe Esports không dây trang bị màng loa TriForce Titanium 50mm, micro Super Wideband rõ nét và chuyển đổi nhanh 2.4GHz/Bluetooth.',
    specs: {
      switchType: 'SmartSwitch Dual Wireless Button',
      sensor: 'TriForce Titanium 50mm',
      dpi: '12Hz - 28kHz',
      pollingRate: '1000Hz HyperSpeed',
      connection: '2.4GHz Wireless / Bluetooth 5.2',
    },
  },
  {
    name: 'Lót chuột Artisan Ninja FX Zero XSoft XL',
    brand: 'Artisan',
    category: 'Lót chuột',
    price: 1650000,
    originalPrice: 1890000,
    stock: 25,
    images: [
      'https://images.unsplash.com/photo-1629429408209-1f912961dbd8?auto=format&fit=crop&w=800&q=80',
    ],
    description:
      'Lót chuột cao cấp sản xuất tại Nhật Bản với bề mặt vải kiểm soát cân bằng, đế Poron chống trượt XSoft và viền may thấp tối ưu di chuột.',
    specs: {
      switchType: 'Stitched Edge Low-Profile',
      sensor: 'Circular Knitted Cloth (Control)',
      dpi: '490 x 420 x 4mm (XL)',
      pollingRate: '8000Hz Sensor Optimized',
      connection: 'Poron Anti-Slip Base',
    },
  },
];

const seedUsers = [
  {
    name: 'Admin GamingGear',
    email: 'admin@gaminggear.vn',
    password: '123456',
    phone: '0901234567',
    address: '78-80 Hoàng Hoa Thám, P.12, Q.Tân Bình, TP.HCM',
    role: 'Owner',
    isLocked: false,
  },
  {
    name: 'Nguyễn Văn Gamer',
    email: 'gamer@gaminggear.vn',
    password: '123456',
    phone: '0987654321',
    address: '123 Nguyễn Trãi, Q.1, TP.HCM',
    role: 'Customer',
    isLocked: false,
  },
];

const seedDatabase = async () => {
  try {
    await connectDB();

    await Promise.all([Product.deleteMany({}), User.deleteMany({})]);

    const [createdProducts, createdUsers] = await Promise.all([
      Product.insertMany(seedProducts),
      User.create(seedUsers),
    ]);

    await Product.syncIndexes();

    console.log(
      `Seed completed: ${createdProducts.length} products, ${createdUsers.length} users.`
    );
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('Seed failed:', error.message);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
    process.exit(1);
  }
};

seedDatabase();
