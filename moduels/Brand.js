const mongoose = require('mongoose');

const brandSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  image: {
    type: String,
    required: true
  },
  productsCount: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

brandSchema.index({ createdAt: -1, _id: -1 });

const Brand = mongoose.model('Brand', brandSchema);

module.exports = Brand;
