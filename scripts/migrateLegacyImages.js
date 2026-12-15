require('dotenv').config();

const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const cloudinary = require('cloudinary').v2;

const Category = require('../moduels/Category');
const Brand = require('../moduels/Brand');
const Product = require('../moduels/Product');

const uploadDirectory = path.resolve(__dirname, '..', 'uploads');
const uploadCache = new Map();

function getLegacyFilename(imageUrl) {
  if (typeof imageUrl !== 'string') return null;
  try {
    const url = new URL(imageUrl);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (!['localhost', '127.0.0.1', 'backeelzobire.vercel.app'].includes(url.hostname)) return null;
    return decodeURIComponent(path.basename(url.pathname));
  } catch {
    return null;
  }
}

async function migrateImage(imageUrl) {
  if (typeof imageUrl !== 'string') return imageUrl;
  if (/^https:\/\/res\.cloudinary\.com\//i.test(imageUrl)) return imageUrl;

  const filename = getLegacyFilename(imageUrl);
  if (!filename) return imageUrl;

  if (uploadCache.has(filename)) return uploadCache.get(filename);

  const localPath = path.join(uploadDirectory, filename);
  if (!fs.existsSync(localPath)) {
    console.warn(`Missing local file: ${filename}`);
    return imageUrl;
  }

  const result = await cloudinary.uploader.upload(localPath, {
    folder: 'elzobir/migrated',
    resource_type: 'image',
    overwrite: false
  });

  if (!result?.secure_url) return imageUrl;
  uploadCache.set(filename, result.secure_url);
  return result.secure_url;
}

async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error('MONGO_URI is not configured');
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary environment variables are not configured');
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });

  let migrated = 0;

  const categories = await Category.find({ image: { $exists: true, $ne: '' } });
  for (const category of categories) {
    const nextImage = await migrateImage(category.image);
    if (nextImage !== category.image) {
      category.image = nextImage;
      await category.save();
      migrated++;
    }
  }

  const brands = await Brand.find({ image: { $exists: true, $ne: '' } });
  for (const brand of brands) {
    const nextImage = await migrateImage(brand.image);
    if (nextImage !== brand.image) {
      brand.image = nextImage;
      await brand.save();
      migrated++;
    }
  }

  const products = await Product.find({ images: { $exists: true, $ne: [] } });
  for (const product of products) {
    const nextImages = await Promise.all((product.images || []).map(migrateImage));
    if (nextImages.some((image, index) => image !== product.images[index])) {
      product.images = nextImages;
      await product.save();
      migrated++;
    }
  }

  console.log(`Legacy image migration complete. Updated ${migrated} records.`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(`Legacy image migration failed: ${error.message}`);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
