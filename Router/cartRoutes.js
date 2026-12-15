const router = require('express').Router();
const { getCart, addToCart, removeFromCart } = require('../controler/cartController');
const { verifyToken } = require('../middleware/auth');

router.get('/', verifyToken, getCart);
router.post('/', verifyToken, addToCart);
router.delete('/:productId', verifyToken, removeFromCart);

module.exports = router;