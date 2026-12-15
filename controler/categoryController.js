const Category = require('../moduels/Category');
const {
  getPagination,
  setPaginationHeaders,
  isPaginationRequested,
  paginatedResult
} = require('../utils/pagination');

exports.getCategories = async (req, res) => {
  try {
    const pagination = getPagination(req, res);
    if (!pagination) return;

    const search = String(req.query.search || req.query.q || '').trim();
    const filter = search
      ? { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }
      : {};
    const [categories, total] = await Promise.all([
      Category.find(filter)
      .select('_id name image createdAt updatedAt')
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit + 1),
      isPaginationRequested(req) ? Category.countDocuments(filter) : Promise.resolve(0)
    ]);
    const hasMore = categories.length > pagination.limit;
    if (hasMore) categories.pop();
    setPaginationHeaders(res, pagination, hasMore);
    if (isPaginationRequested(req)) {
      return res.status(200).json(paginatedResult(categories, total, pagination));
    }
    res.status(200).json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createCategory = async (req, res) => {
  try {
    const image = req.uploadedImage || req.body.image;
    if (!req.body.name || !image) {
      return res.status(400).json({ message: 'Name and image are required' });
    }

    const newCategory = await Category.create({
      name: req.body.name,
      image
    });
    res.status(201).json(newCategory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateCategory = async (req, res) => {
  try {
    const payload = { ...req.body };
    if (req.uploadedImage) payload.image = req.uploadedImage;

    const updatedCategory = await Category.findByIdAndUpdate(req.params.id, payload, { new: true });
    if (!updatedCategory) return res.status(404).json({ message: 'Category not found' });
    res.status(200).json(updatedCategory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.deleteCategory = async (req, res) => {
  try {
    const deleted = await Category.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Category not found' });
    res.status(200).json({ message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
