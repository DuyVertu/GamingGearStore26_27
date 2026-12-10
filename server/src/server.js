import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import connectDB from './config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { default: app } = await import('./app.js');
const { default: Product } = await import('./models/Product.js');
const { loadCatalogSnapshot } = await import('./utils/productCache.js');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    await loadCatalogSnapshot(() => Product.find({}).sort({ createdAt: -1 }).lean()).catch(
      () => {}
    );
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error(`Failed to start server: ${error.message}`);
    process.exit(1);
  }
};

startServer();
