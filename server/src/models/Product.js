import mongoose from 'mongoose';

const productSpecsSchema = new mongoose.Schema(
  {
    switchType: { type: String, default: '', trim: true },
    sensor: { type: String, default: '', trim: true },
    dpi: { type: String, default: '', trim: true },
    pollingRate: { type: String, default: '', trim: true },
    connection: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Vui lòng nhập tên sản phẩm'],
      trim: true,
    },
    brand: {
      type: String,
      required: [true, 'Vui lòng nhập thương hiệu'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Vui lòng nhập danh mục'],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, 'Vui lòng nhập giá bán'],
      min: 0,
    },
    originalPrice: {
      type: Number,
      min: 0,
      default: 0,
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    images: {
      type: [String],
      default: [],
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    specs: {
      type: productSpecsSchema,
      default: () => ({}),
    },
  },
  { timestamps: true }
);

// Compound Indexes tối ưu lọc >= 4 tiêu chí (< 50ms DB execution)
productSchema.index({ category: 1, brand: 1, price: 1 });
productSchema.index({ 'specs.switchType': 1, 'specs.connection': 1, price: 1 });
productSchema.index({ 'specs.sensor': 1, 'specs.dpi': 1, 'specs.pollingRate': 1 });
productSchema.index({ brand: 1, 'specs.sensor': 1, 'specs.pollingRate': 1, price: 1 });
productSchema.index({ brand: 1, 'specs.switchType': 1, 'specs.pollingRate': 1, price: 1 });

// Text Index hỗ trợ tìm kiếm nhanh theo tên và thương hiệu
productSchema.index({ name: 'text', brand: 'text' });

const Product = mongoose.model('Product', productSchema);

export default Product;
