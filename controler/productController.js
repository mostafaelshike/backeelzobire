const Product = require('../moduels/Product');
const mongoose = require('mongoose');
const { parseBoolean } = require('../utils/uploads');
const {
  getPagination,
  setPaginationHeaders,
  isPaginationRequested
} = require('../utils/pagination');
const { increment } = require('../utils/redisCache');

const ADMIN_ORDERS_CACHE_VERSION = 'cache:orders:admin:version';

function buildFeatures(body) {
  const nested = body.features && typeof body.features === 'object' ? body.features : {};
  return {
    isOriginal: parseBoolean(
      nested.isOriginal ?? body['features[isOriginal]'] ?? body.isOriginal,
      true
    ),
    returnPolicy: nested.returnPolicy || body['features[returnPolicy]'] || body.returnPolicy || 'سياسة استبدال مرنة',
    warranty: nested.warranty || body['features[warranty]'] || body.warranty || 'ضمان زير'
  };
}

function collectImages(req) {
  if (req.uploadedImages && req.uploadedImages.length) return req.uploadedImages;
  if (req.uploadedImage) return [req.uploadedImage];
  if (Array.isArray(req.body.images)) return req.body.images.filter(Boolean);
  if (req.body.images) return [req.body.images];
  return [];
}

exports.getProducts = async (req, res) => {
  try {
    const {
      search,
      q,
      category,
      brand,
      minPrice,
      maxPrice,
      sort,
      format
    } = req.query;
    const pagination = getPagination(req, res);
    if (!pagination) return;

    const queryFilter = {};

    const searchTerm = (search || q || '').trim();
    if (searchTerm) {
      queryFilter.$or = [
        { title: { $regex: searchTerm, $options: 'i' } },
        { description: { $regex: searchTerm, $options: 'i' } }
      ];
    }

    if (category && category !== 'all' && mongoose.Types.ObjectId.isValid(category)) {
      queryFilter.category = category;
    }

    if (brand && brand !== 'all' && mongoose.Types.ObjectId.isValid(brand)) {
      queryFilter.brand = brand;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      queryFilter.price = {};
      if (minPrice !== undefined && minPrice !== '') queryFilter.price.$gte = Number(minPrice);
      if (maxPrice !== undefined && maxPrice !== '') queryFilter.price.$lte = Number(maxPrice);
    }

    let sortOptions = { createdAt: -1 };
    if (sort === 'oldest' || sort === 'createdAt_asc') {
      sortOptions = { createdAt: 1 };
    } else if (sort === 'price_asc' || sort === 'الأقل سعرًا') {
      sortOptions = { price: 1 };
    } else if (sort === 'price_desc' || sort === 'الأعلى سعرًا') {
      sortOptions = { price: -1 };
    } else if (sort === 'newest' || sort === 'createdAt_desc') {
      sortOptions = { createdAt: -1 };
    }
    sortOptions._id = Object.values(sortOptions)[0];

    const total = await Product.countDocuments(queryFilter);

    let query = Product.find(queryFilter)
      .select('_id title description price images category brand stockStatus features createdAt updatedAt')
      .populate('category', 'name image')
      .populate('brand', 'name image')
      .sort(sortOptions);

    query = query.skip(pagination.skip).limit(pagination.limit + 1);

    const products = await query;
    const hasMore = products.length > pagination.limit;
    if (hasMore) products.pop();

    res.setHeader('X-Total-Count', total);
    setPaginationHeaders(res, pagination, hasMore);

    if (format === 'paginated' || isPaginationRequested(req)) {
      return res.status(200).json({
        products,
        total,
        page: pagination.page,
        limit: pagination.limit,
        pages: Math.max(1, Math.ceil(total / pagination.limit)),
        hasMore
      });
    }

    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getProductById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'معرف المنتج غير صحيح' });
    }
    const product = await Product.findById(req.params.id)
      .populate('category', 'name image')
      .populate('brand', 'name image');
    if (!product) return res.status(404).json({ message: 'المنتج غير موجود' });
    res.status(200).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createProduct = async (req, res) => {
  try {
    const images = collectImages(req);
    let { title, description, price, category, brand, stockStatus } = req.body;

    title = (title || '').trim();
    description = (description || '').trim();
    const numPrice = Number(price);

    if (!title || title.length < 2) {
      return res.status(400).json({ message: 'اسم المنتج مطلوب ويجب أن يكون حرفين على الأقل' });
    }
    if (!description || description.length < 5) {
      return res.status(400).json({ message: 'وصف المنتج مطلوب ويجب أن يكون 5 أحرف على الأقل' });
    }
    if (price === undefined || isNaN(numPrice) || numPrice < 0) {
      return res.status(400).json({ message: 'السعر يجب أن يكون رقماً موجباً' });
    }
    if (!category || !mongoose.Types.ObjectId.isValid(category)) {
      return res.status(400).json({ message: 'قسم المنتج غير صحيح أو غير موجود' });
    }
    if (!brand || !mongoose.Types.ObjectId.isValid(brand)) {
      return res.status(400).json({ message: 'ماركة المنتج غير صحيحة أو غير موجودة' });
    }
    if (!images.length) {
      return res.status(400).json({ message: 'يرجى رفع صورة واحدة على الأقل للمنتج' });
    }

    const newProduct = await Product.create({
      title,
      description,
      price: numPrice,
      images,
      category,
      brand,
      stockStatus: stockStatus || 'متوفر — جاهز للشحن',
      features: buildFeatures(req.body)
    });

    const populated = await Product.findById(newProduct._id)
      .populate('category', 'name image')
      .populate('brand', 'name image');
    await increment(ADMIN_ORDERS_CACHE_VERSION);

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'معرف المنتج غير صحيح' });
    }

    const payload = { ...req.body };
    delete payload.retainedImages;
    const images = collectImages(req);
    if (req.body.retainedImages !== undefined) {
      let requestedImages;
      try {
        requestedImages = JSON.parse(req.body.retainedImages);
      } catch {
        return res.status(400).json({ message: 'قائمة الصور غير صحيحة' });
      }

      if (!Array.isArray(requestedImages)) {
        return res.status(400).json({ message: 'قائمة الصور غير صحيحة' });
      }

      const existingProduct = await Product.findById(req.params.id).select('images');
      if (!existingProduct) return res.status(404).json({ message: 'المنتج غير موجود' });

      const existingImages = new Set(existingProduct.images || []);
      const retainedImages = requestedImages.filter(
        (image) => typeof image === 'string' && existingImages.has(image)
      );
      if (retainedImages.length !== requestedImages.length) {
        return res.status(400).json({ message: 'قائمة الصور تحتوي على صور غير صالحة' });
      }

      payload.images = [...new Set([...retainedImages, ...images])];
      if (!payload.images.length) {
        return res.status(400).json({ message: 'يجب أن يحتوي المنتج على صورة واحدة على الأقل' });
      }
    } else if (images.length) {
      payload.images = images;
    }

    if (payload.title !== undefined) {
      payload.title = payload.title.trim();
      if (payload.title.length < 2) {
        return res.status(400).json({ message: 'اسم المنتج يجب أن يكون حرفين على الأقل' });
      }
    }
    if (payload.description !== undefined) {
      payload.description = payload.description.trim();
      if (payload.description.length < 5) {
        return res.status(400).json({ message: 'وصف المنتج يجب أن يكون 5 أحرف على الأقل' });
      }
    }
    if (payload.price !== undefined) {
      const numPrice = Number(payload.price);
      if (isNaN(numPrice) || numPrice < 0) {
        return res.status(400).json({ message: 'السعر يجب أن يكون رقماً موجباً' });
      }
      payload.price = numPrice;
    }

    payload.features = buildFeatures(req.body);

    const updatedProduct = await Product.findByIdAndUpdate(req.params.id, payload, { new: true })
      .populate('category', 'name image')
      .populate('brand', 'name image');

    if (!updatedProduct) return res.status(404).json({ message: 'المنتج غير موجود' });
    await increment(ADMIN_ORDERS_CACHE_VERSION);
    res.status(200).json(updatedProduct);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'معرف المنتج غير صحيح' });
    }
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'المنتج غير موجود' });
    await increment(ADMIN_ORDERS_CACHE_VERSION);
    res.status(200).json({ message: 'تم حذف المنتج بنجاح' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
