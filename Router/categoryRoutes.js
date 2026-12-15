const router = require('express').Router();
const { getCategories, createCategory, updateCategory, deleteCategory } = require('../controler/categoryController');
const { verifyTokenAndAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { attachUploadedImages } = require('../utils/uploads');

router.get('/', getCategories);
router.post('/', verifyTokenAndAdmin, upload.single('image'), attachUploadedImages, createCategory);
router.put('/:id', verifyTokenAndAdmin, upload.single('image'), attachUploadedImages, updateCategory);
router.delete('/:id', verifyTokenAndAdmin, deleteCategory);

module.exports = router;
