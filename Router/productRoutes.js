const router = require('express').Router();
const { getProducts, getProductById, createProduct, updateProduct, deleteProduct } = require('../controler/productController');
const { verifyTokenAndAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { attachUploadedImages } = require('../utils/uploads');

router.get('/', getProducts);
router.get('/:id', getProductById);
router.post('/', verifyTokenAndAdmin, upload.array('images', 8), attachUploadedImages, createProduct);
router.put('/:id', verifyTokenAndAdmin, upload.array('images', 8), attachUploadedImages, updateProduct);
router.delete('/:id', verifyTokenAndAdmin, deleteProduct);

module.exports = router;
