const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  title: { 
    type: String, 
    required: true,
    trim: true 
  },
  description: { 
    type: String, 
    required: true 
  },
  price: { 
    type: Number, 
    required: true,
    min: 0 
  },
  images: [{ 
    type: String, 
    required: true 
  }],
  category: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Category', 
    required: true 
  },
  brand: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Brand', 
    required: true 
  },
  stockStatus: { 
    type: String, 
    default: 'متوفر — جاهز للشحن' 
  },
  features: {
    isOriginal: { type: Boolean, default: true },
    returnPolicy: { type: String, default: 'سياسة استبدال مرنة' },
    warranty: { type: String, default: 'ضمان زير' }
  }
}, { timestamps: true });

productSchema.index({ createdAt: -1, _id: -1 });
productSchema.index({ category: 1, createdAt: -1, _id: -1 });
productSchema.index({ brand: 1, createdAt: -1, _id: -1 });
productSchema.index({ price: 1, _id: 1 });
productSchema.index({ price: -1, _id: -1 });

const Product = mongoose.model('Product', productSchema);

module.exports = Product;