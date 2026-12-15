const router = require('express').Router();
const { getBrands, createBrand, updateBrand, deleteBrand } = require('../controler/brandController');
const { verifyTokenAndAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { attachUploadedImages } = require('../utils/uploads');

router.get('/', getBrands);
router.post('/', verifyTokenAndAdmin, upload.single('image'), attachUploadedImages, createBrand);
router.put('/:id', verifyTokenAndAdmin, upload.single('image'), attachUploadedImages, updateBrand);
router.delete('/:id', verifyTokenAndAdmin, deleteBrand);

module.exports = router;
