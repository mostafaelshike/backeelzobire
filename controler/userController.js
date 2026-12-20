const User = require('../moduels/User');
const Product = require('../moduels/Product');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const {
  getPagination,
  setPaginationHeaders,
  isPaginationRequested,
  paginatedResult
} = require('../utils/pagination');

function sanitizeUser(user) {
  const data = user.toObject ? user.toObject() : { ...user };
  delete data.password;
  return data;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.register = async (req, res) => {
  try {
    let { name, email, password, phone } = req.body;

    name = (name || '').trim();
    email = (email || '').trim().toLowerCase();
    phone = (phone || '').trim();
    password = (password || '').trim();

    if (!name || name.length < 3) {
      return res.status(400).json({ message: 'الاسم مطلوب ويجب أن يكون 3 أحرف على الأقل' });
    }

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: 'البريد الإلكتروني غير صحيح' });
    }

    if (!phone || phone.length < 8) {
      return res.status(400).json({ message: 'رقم الهاتف غير صحيح' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
    }

    const existing = await User.findOne({ $or: [{ email }, { phone }] });
    if (existing) return res.status(400).json({ message: 'المستخدم موجود بالفعل بهذا البريد أو الهاتف' });

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      phone,
      favorites: []
    });

    res.status(201).json({
      message: 'تم تسجيل المستخدم بنجاح',
      user: sanitizeUser(user)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, phone, password, adminOnly } = req.body;
    const identifier = (email || phone || '').trim();
    const cleanPassword = (password || '').trim();

    if (!identifier || !cleanPassword) {
      return res.status(400).json({ message: 'البريد الإلكتروني/الهاتف وكلمة المرور مطلوبة' });
    }

    const user = await User.findOne({
      $or: [
        { email: identifier.toLowerCase() },
        { phone: identifier }
      ]
    });

    if (!user) return res.status(400).json({ message: 'البيانات غير صحيحة، تحقق من البريد/الهاتف أو كلمة المرور' });

    const isMatch = await bcrypt.compare(cleanPassword, user.password);
    if (!isMatch) return res.status(400).json({ message: 'البيانات غير صحيحة، تحقق من البريد/الهاتف أو كلمة المرور' });

    const wantsAdmin = adminOnly === true || adminOnly === 'true';
    if (wantsAdmin && user.role !== 'admin') {
      return res.status(403).json({ message: 'صلاحيات مسئول مطلوبة' });
    }

    const token = jwt.sign(
      { userId: user._id, email: user.email, role: user.role },
      process.env.JWT_SECRET || 'secret',
      { expiresIn: '30d' }
    );

    res.status(200).json({
      message: 'تم تسجيل الدخول بنجاح',
      token,
      role: user.role,
      user: sanitizeUser(user)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password').populate('favorites');
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    res.status(200).json({ user: sanitizeUser(user) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getUsers = async (req, res) => {
  try {
    const pagination = getPagination(req, res);
    if (!pagination) return;

    const search = String(req.query.search || req.query.q || '').trim();
    const role = String(req.query.role || '').trim();
    const filter = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
        { phone: { $regex: escaped, $options: 'i' } }
      ];
    }
    if (role === 'admin' || role === 'user') filter.role = role;

    const [users, total] = await Promise.all([
      User.find(filter)
      .select('_id name email phone role addresses createdAt updatedAt')
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit + 1),
      isPaginationRequested(req) ? User.countDocuments(filter) : Promise.resolve(0)
    ]);
    const hasMore = users.length > pagination.limit;
    if (hasMore) users.pop();
    setPaginationHeaders(res, pagination, hasMore);
    if (isPaginationRequested(req)) {
      return res.status(200).json(paginatedResult(users, total, pagination));
    }
    res.status(200).json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'المستخدم غير موجود' });
    res.status(200).json({ message: 'تم حذف المستخدم بنجاح' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getFavorites = async (req, res) => {
  try {
    const pagination = getPagination(req, res);
    if (!pagination) return;

    const user = await User.findById(req.user.userId).select('favorites').populate({
      path: 'favorites',
      options: { skip: pagination.skip, limit: pagination.limit + 1 },
      populate: [
        { path: 'category', select: 'name image' },
        { path: 'brand', select: 'name image' }
      ]
    });
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    const favorites = user.favorites || [];
    const hasMore = favorites.length > pagination.limit;
    if (hasMore) favorites.pop();
    setPaginationHeaders(res, pagination, hasMore);
    res.status(200).json(favorites);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.toggleFavorite = async (req, res) => {
  try {
    const { productId } = req.params;
    if (!productId) return res.status(400).json({ message: 'معرف المنتج مطلوب' });

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: 'المنتج غير موجود' });

    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });

    if (!user.favorites) user.favorites = [];

    const index = user.favorites.findIndex(id => id.toString() === productId);
    let added = false;

    if (index > -1) {
      user.favorites.splice(index, 1);
      added = false;
    } else {
      user.favorites.push(productId);
      added = true;
    }

    await user.save();
    const updatedUser = await User.findById(req.user.userId).populate({
      path: 'favorites',
      populate: ['category', 'brand']
    });

    res.status(200).json({
      message: added ? 'تم إضافة المنتج للمفضلة' : 'تم إزالة المنتج من المفضلة',
      added,
      favorites: updatedUser.favorites || []
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.removeFavorite = async (req, res) => {
  try {
    const { productId } = req.params;
    const user = await User.findById(req.user.userId);
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });

    if (user.favorites) {
      user.favorites = user.favorites.filter(id => id.toString() !== productId);
      await user.save();
    }

    const updatedUser = await User.findById(req.user.userId).populate({
      path: 'favorites',
      populate: ['category', 'brand']
    });

    res.status(200).json({
      message: 'تم إزالة المنتج من المفضلة',
      favorites: updatedUser.favorites || []
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
