import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401);
      throw new Error('Không có quyền truy cập, thiếu token xác thực');
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      res.status(401);
      throw new Error('Token xác thực không hợp lệ');
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      res.status(401);
      throw new Error('Tài khoản không tồn tại hoặc đã bị xóa');
    }

    if (user.isLocked !== false) {
      res.status(403);
      throw new Error('Tài khoản của bạn đã bị khóa');
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      res.status(401);
      return next(new Error('Token không hợp lệ hoặc đã hết hạn'));
    }
    next(error);
  }
};

export const isOwner = (req, res, next) => {
  if (!req.user || req.user.role !== 'Owner') {
    res.status(403);
    return next(new Error('Chỉ tài khoản Owner mới có quyền truy cập tài nguyên này'));
  }

  next();
};
