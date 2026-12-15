const Brand = require('../moduels/Brand');
const {
  getPagination,
  setPaginationHeaders,
  isPaginationRequested,
  paginatedResult
} = require('../utils/pagination');

exports.getBrands = async (req, res) => {
  try {
    const pagination = getPagination(req, res);
    if (!pagination) return;

    const search = String(req.query.search || '').trim();
    const filter = search
      ? { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }
      : {};
    const [brands, total] = await Promise.all([
      Brand.find(filter)
      .select('_id name image productsCount createdAt updatedAt')
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit + 1),
      isPaginationRequested(req) ? Brand.countDocuments(filter) : Promise.resolve(0)
    ]);
    const hasMore = brands.length > pagination.limit;
    if (hasMore) brands.pop();
    setPaginationHeaders(res, pagination, hasMore);
    if (isPaginationRequested(req)) {
      return res.status(200).json(paginatedResult(brands, total, pagination));
    }
    res.status(200).json(brands);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createBrand = async (req, res) => {
  try {
    const image = req.uploadedImage || req.body.image;
    if (!req.body.name || !image) {
      return res.status(400).json({ message: 'Name and image are required' });
    }

    const newBrand = await Brand.create({
      name: req.body.name,
      image,
      productsCount: Number(req.body.productsCount) || 0
    });
    res.status(201).json(newBrand);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateBrand = async (req, res) => {
  try {
    const payload = { ...req.body };
    if (req.uploadedImage) payload.image = req.uploadedImage;
    if (payload.productsCount !== undefined) {
      payload.productsCount = Number(payload.productsCount) || 0;
    }

    const updatedBrand = await Brand.findByIdAndUpdate(req.params.id, payload, { new: true });
    if (!updatedBrand) return res.status(404).json({ message: 'Brand not found' });
    res.status(200).json(updatedBrand);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.deleteBrand = async (req, res) => {
  try {
    const deleted = await Brand.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Brand not found' });
    res.status(200).json({ message: 'Brand deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
