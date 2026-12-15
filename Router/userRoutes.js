const router = require('express').Router();
const {
  register,
  login,
  getProfile,
  getUsers,
  deleteUser,
  getFavorites,
  toggleFavorite,
  removeFavorite
} = require('../controler/userController');
const { verifyToken, verifyTokenAndAdmin } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/', verifyTokenAndAdmin, getUsers);
router.delete('/:id', verifyTokenAndAdmin, deleteUser);
router.get('/profile', verifyToken, getProfile);

router.get('/favorites', verifyToken, getFavorites);
router.post('/favorites/:productId', verifyToken, toggleFavorite);
router.delete('/favorites/:productId', verifyToken, removeFavorite);

module.exports = router;

