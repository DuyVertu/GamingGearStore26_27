import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const getJwtExpiresIn = () => process.env.JWT_EXPIRES_IN || '7d';

const generateToken = (user) => {
  const expiresIn = getJwtExpiresIn();
  const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn,
  });
  return { token, expiresIn };
};

const formatUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  address: user.address,
  role: user.role,
  isLocked: user.isLocked,
  wishlist: user.wishlist,
  cart: user.cart,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const register = async (req, res, next) => {
  try {
    const { name, email, password, phone = '', address = '' } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      res.status(400);
      throw new Error('Vui lòng nhập đầy đủ họ tên, email và mật khẩu');
    }

    if (password.length < 6) {
      res.status(400);
      throw new Error('Mật khẩu phải có ít nhất 6 ký tự');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail }).lean();

    if (existingUser) {
      res.status(409);
      throw new Error('Email đã được đăng ký');
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      phone: typeof phone === 'string' ? phone.trim() : '',
      address: typeof address === 'string' ? address.trim() : '',
      role: 'Customer',
    });

    const { token, expiresIn } = generateToken(user);

    res.status(201).json({
      success: true,
      message: 'Đăng ký tài khoản thành công',
      token,
      expiresIn,
      user: formatUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email?.trim() || !password) {
      res.status(400);
      throw new Error('Vui lòng nhập email và mật khẩu');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      throw new Error('Email hoặc mật khẩu không chính xác');
    }

    if (user.isLocked) {
      res.status(403);
      throw new Error('Tài khoản của bạn đã bị khóa');
    }

    const { token, expiresIn } = generateToken(user);

    res.status(200).json({
      success: true,
      message: 'Đăng nhập thành công',
      token,
      expiresIn,
      user: formatUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-password').lean();

    if (!user) {
      res.status(404);
      throw new Error('Không tìm thấy thông tin người dùng');
    }

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const { name, phone, address } = req.body;
    const updates = {};

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        res.status(400);
        throw new Error('Họ tên không được để trống');
      }
      updates.name = trimmedName;
    }

    if (phone !== undefined) {
      updates.phone = String(phone).trim();
    }

    if (address !== undefined) {
      updates.address = String(address).trim();
    }

    const updatedUser = await User.findByIdAndUpdate(req.user._id, updates, {
      returnDocument: 'after',
      runValidators: true,
    })
      .select('-password')
      .lean();

    if (!updatedUser) {
      res.status(404);
      throw new Error('Không tìm thấy người dùng');
    }

    res.status(200).json({
      success: true,
      message: 'Cập nhật hồ sơ thành công',
      user: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const currentPassword = req.body.currentPassword ?? req.body.oldPassword;
    const { newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      res.status(400);
      throw new Error('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới');
    }

    if (newPassword.length < 6) {
      res.status(400);
      throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự');
    }

    if (currentPassword === newPassword) {
      res.status(400);
      throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      res.status(404);
      throw new Error('Không tìm thấy người dùng');
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      res.status(400);
      throw new Error('Mật khẩu hiện tại không chính xác');
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Đổi mật khẩu thành công',
    });
  } catch (error) {
    next(error);
  }
};
