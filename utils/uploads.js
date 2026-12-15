const { Readable } = require('stream');
const cloudinary = require('cloudinary').v2;

if (
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
}

function uploadBuffer(file) {
  const config = cloudinary.config();
  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    throw new Error('Cloudinary is not configured');
  }

  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      { folder: 'elzobir', resource_type: 'image' },
      (error, result) => {
        if (error) return reject(error);
        if (!result || !result.secure_url) {
          return reject(new Error('Cloudinary did not return a secure image URL'));
        }
        resolve(result.secure_url);
      }
    );

    Readable.from([file.buffer]).pipe(upload);
  });
}

async function persistFile(file) {
  return uploadBuffer(file);
}

async function attachUploadedImages(req, res, next) {
  try {
    if (req.file) {
      req.uploadedImage = await persistFile(req.file);
    }

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length) {
      req.uploadedImages = await Promise.all(files.map(persistFile));
    }

    next();
  } catch (error) {
    console.error('Cloudinary image upload failed:', error.message);
    res.status(502).json({ message: 'Image upload failed. Please try again.' });
  }
}

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
}

module.exports = { persistFile, attachUploadedImages, parseBoolean };
