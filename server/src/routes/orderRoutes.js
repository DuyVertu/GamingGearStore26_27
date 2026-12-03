import express from 'express';
import {
  createOrder,
  getMyOrders,
  getAllOrders,
  updateOrderStatus,
  getAdminStats,
} from '../controllers/orderController.js';
import { protect, isOwner } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Customer routes
router.post('/', protect, createOrder);
router.get('/my-orders', protect, getMyOrders);

// Owner protected routes
router.get('/stats', protect, isOwner, getAdminStats);
router.get('/', protect, isOwner, getAllOrders);
router.patch('/:id/status', protect, isOwner, updateOrderStatus);

export default router;
