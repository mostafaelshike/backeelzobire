const router = require('express').Router();
const {
  createOrder,
  getUserOrders,
  getAllOrdersForAdmin,
  getOrderById,
  updateOrderStatus
} = require('../controler/orderController');
const { verifyToken, verifyTokenAndAdmin } = require('../middleware/auth');

router.post('/', verifyToken, createOrder);
router.get('/my-orders', verifyToken, getUserOrders);
router.get('/admin/all', verifyTokenAndAdmin, getAllOrdersForAdmin);
router.get('/:id', verifyTokenAndAdmin, getOrderById);
router.put('/:id/status', verifyTokenAndAdmin, updateOrderStatus);

module.exports = router;
