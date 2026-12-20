const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  orderItems: [
    {
      product: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Product', 
        required: true 
      },
      productTitle: { type: String, default: '' },
      productImages: [{ type: String, default: [] }],
      quantity: { type: Number, required: true },
      price: { type: Number, required: true }
    }
  ],
  shippingAddress: {
    city: { type: String, required: true },
    street: { type: String, required: true },
    details: { type: String, default: '' },
    phone: { type: String, required: true }
  },
  paymentMethod: { 
    type: String, 
    enum: ['CashOnDelivery', 'OnlinePayment'], 
    default: 'CashOnDelivery' 
  },
  totalOrderPrice: { 
    type: Number, 
    required: true 
  },
  isPaid: { 
    type: Boolean, 
    default: false 
  },
  isDelivered: { 
    type: Boolean, 
    default: false 
  },
  status: { 
    type: String, 
    enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'], 
    default: 'pending' 
  }
}, { timestamps: true });

orderSchema.index({ user: 1, createdAt: -1, _id: -1 });
orderSchema.index({ createdAt: -1, _id: -1 });

const Order = mongoose.model('Order', orderSchema);

module.exports = Order;