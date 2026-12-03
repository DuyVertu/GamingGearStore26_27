import express from 'express';
import {
  getWishlist,
  toggleWishlist,
  getCart,
  mergeCart,
  updateCart,
  getUsers,
  toggleUserLock,
} from '../controllers/userController.js';
import { protect, isOwner } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Wishlist
router.get('/wishlist', protect, getWishlist);
router.post('/wishlist/:productId', protect, toggleWishlist);

// Cart & Sync
router.get('/cart', protect, getCart);
router.post('/cart/merge', protect, mergeCart);
router.put('/cart', protect, updateCart);

// Admin User Management
router.get('/', protect, isOwner, getUsers);
router.patch('/:id/lock', protect, isOwner, toggleUserLock);

export default router;
