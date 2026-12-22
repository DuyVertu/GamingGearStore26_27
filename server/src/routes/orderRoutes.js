import express from 'express';
import {
  createOrder,
  getMyOrders,
  getOrderById,
  getAllOrders,
  updateOrderStatus,
  getAdminStats,
} from '../controllers/orderController.js';
import { protect, isOwner } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Customer routes
router.post('/', protect, createOrder);
router.get('/my-orders', protect, getMyOrders);
router.get('/my', protect, getMyOrders);

// Owner protected routes
router.get('/stats', protect, isOwner, getAdminStats);
router.get('/', protect, isOwner, getAllOrders);
router.patch('/:id/status', protect, isOwner, updateOrderStatus);

// Order detail (Owner xem mọi đơn, Customer chỉ xem đơn của chính mình)
router.get('/:id', protect, getOrderById);

export default router;
