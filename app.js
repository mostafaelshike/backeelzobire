const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();
const { connectRedis } = require('./utils/redisCache');

const categoryRoutes = require('./Router/categoryRoutes');
const brandRoutes = require('./Router/brandRoutes');
const productRoutes = require('./Router/productRoutes');
const userRoutes = require('./Router/userRoutes');
const cartRoutes = require('./Router/cartRoutes');
const orderRoutes = require('./Router/orderRoutes');

const app = express();

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:4200,http://127.0.0.1:4200')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    if (/^https:\/\/[^/]+\.vercel\.app$/.test(origin)) return callback(null, true);
    if (/^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):\d+$/.test(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (req, res) => {
  const configuredUri = process.env.MONGO_URI || '';
  res.status(200).json({
    status: 'ok',
    databaseConfigured: Boolean(configuredUri) && !isLocalMongoUri(configuredUri),
    databaseConnected: mongoose.connection.readyState === 1
  });
});

let mongoConnection;

function isLocalMongoUri(uri) {
  return /^mongodb:\/\/(?:localhost|127\.0\.0\.1)(?:[:/]|$)/i.test(uri);
}

function ensureDatabaseConnection() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!MONGO_URI || isLocalMongoUri(MONGO_URI)) {
    return Promise.reject(new Error('MONGO_URI is not configured'));
  }
  if (!mongoConnection) {
    mongoConnection = mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000
    }).catch((error) => {
      mongoConnection = undefined;
      throw error;
    });
  }
  return mongoConnection;
}

app.use('/api', async (req, res, next) => {
  try {
    await ensureDatabaseConnection();
    next();
  } catch (error) {
    next(error);
  }
});

app.use('/api/categories', categoryRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/products', productRoutes);
app.use('/api/users', userRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);

app.get('/', (req, res) => {
  res.status(200).json({ message: 'E-Commerce API is running successfully...' });
});

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/ecommerce-db';

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  return res.status(500).json({ message: 'Database connection failed', error: error.message });
});

if (require.main === module) {
  ensureDatabaseConnection()
    .then(() => connectRedis())
    .then(() => {
      app.listen(PORT, '0.0.0.0');
    })
    .catch((error) => {
      console.error('Database connection failed:', error.message);
      process.exitCode = 1;
    });
}

module.exports = app;
