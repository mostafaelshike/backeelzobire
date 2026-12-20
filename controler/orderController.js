const Order = require('../moduels/Order');
const Cart = require('../moduels/Cart');
const User = require('../moduels/User');
const {
  getPagination,
  setPaginationHeaders,
  isPaginationRequested,
  paginatedResult
} = require('../utils/pagination');
const { getJson, setJson, increment } = require('../utils/redisCache');

const ADMIN_ORDERS_CACHE_VERSION = 'cache:orders:admin:version';
const ADMIN_ORDERS_CACHE_TTL_SECONDS = 30;

const orderPopulate = [
  { path: 'user', select: 'name email phone' },
  { path: 'orderItems.product', select: 'title images price' }
];

exports.createOrder = async (req, res) => {
  try {
    const { shippingAddress, paymentMethod } = req.body;

    const cart = await Cart.findOne({ user: req.user.userId })
      .populate('items.product', 'title images price');
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    const orderItems = cart.items.map((item) => {
      const product = item.product && typeof item.product === 'object' ? item.product : null;
      return {
        product: product?._id ?? item.product,
        productTitle: product?.title || '',
        productImages: Array.isArray(product?.images) ? product.images : [],
        quantity: item.quantity,
        price: item.price
      };
    });

    const order = await Order.create({
      user: req.user.userId,
      orderItems,
      shippingAddress,
      paymentMethod,
      totalOrderPrice: cart.totalPrice
    });

    await Cart.findOneAndDelete({ user: req.user.userId });
    await increment(ADMIN_ORDERS_CACHE_VERSION);

    res.status(201).json({ message: 'Order placed successfully', order });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getUserOrders = async (req, res) => {
  try {
    const pagination = getPagination(req, res);
    if (!pagination) return;

    const orders = await Order.find({ user: req.user.userId })
      .select('_id user orderItems shippingAddress paymentMethod totalOrderPrice isPaid isDelivered status createdAt updatedAt')
      .populate('orderItems.product', 'title images')
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit + 1);
    const hasMore = orders.length > pagination.limit;
    if (hasMore) orders.pop();
    setPaginationHeaders(res, pagination, hasMore);
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getAllOrdersForAdmin = async (req, res) => {
  try {
    const pagination = getPagination(req, res);
    if (!pagination) return;

    const search = String(req.query.search || req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const filter = {};
    if (status && status !== 'all') filter.status = status;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchingUsers = await User.find({
        $or: [
          { name: { $regex: escaped, $options: 'i' } },
          { email: { $regex: escaped, $options: 'i' } },
          { phone: { $regex: escaped, $options: 'i' } }
        ]
      }).distinct('_id');
      filter.$or = [
        { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: escaped, options: 'i' } } },
        { user: { $in: matchingUsers } }
      ];
    }

    const cacheVersion = await getJson(ADMIN_ORDERS_CACHE_VERSION);
    const version = cacheVersion || '0';
    const searchKey = encodeURIComponent(search).replace(/%/g, '_');
    const cacheKey = `cache:orders:admin:${version}:page:${pagination.page}:limit:${pagination.limit}:status:${status || 'all'}:search:${searchKey}`;
    const cachedOrders = await getJson(cacheKey);
    let orders;
    let hasMore;
    let cacheHit = false;
    if (cachedOrders) {
      orders = cachedOrders.orders;
      hasMore = cachedOrders.hasMore;
      cacheHit = true;
    } else {
      orders = await Order.find(filter)
        .select('_id user orderItems shippingAddress paymentMethod totalOrderPrice isPaid isDelivered status createdAt updatedAt')
        .populate(orderPopulate)
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit + 1);
      hasMore = orders.length > pagination.limit;
      if (hasMore) orders.pop();
      await setJson(cacheKey, { orders, hasMore }, ADMIN_ORDERS_CACHE_TTL_SECONDS);
    }

    const [total, statusRows] = await Promise.all([
      Order.countDocuments(filter),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }])
    ]);
    const statusCounts = Object.fromEntries(statusRows.map(row => [row._id, row.count]));
    setPaginationHeaders(res, pagination, hasMore);
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    if (isPaginationRequested(req)) {
      return res.status(200).json({
        ...paginatedResult(orders, total, pagination),
        statusCounts
      });
    }
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id).populate(orderPopulate);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.status(200).json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateOrderStatus = async (req, res) => {
  try {
    const { status, isPaid, isDelivered } = req.body;
    const payload = {};
    if (status) payload.status = status;
    if (isPaid !== undefined) payload.isPaid = isPaid === true || isPaid === 'true';
    if (isDelivered !== undefined) payload.isDelivered = isDelivered === true || isDelivered === 'true';
    if (status === 'delivered') payload.isDelivered = true;
    if (status === 'cancelled') payload.isDelivered = false;

    const updatedOrder = await Order.findByIdAndUpdate(req.params.id, payload, { new: true })
      .populate(orderPopulate);

    if (!updatedOrder) return res.status(404).json({ message: 'Order not found' });
    await increment(ADMIN_ORDERS_CACHE_VERSION);
    res.status(200).json(updatedOrder);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
