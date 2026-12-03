import express from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/productController.js';
import { protect, isOwner } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Public routes
router.get('/', getProducts);
router.get('/:id', getProductById);

// Owner protected routes
router.post('/', protect, isOwner, createProduct);
router.put('/:id', protect, isOwner, updateProduct);
router.delete('/:id', protect, isOwner, deleteProduct);

export default router;
