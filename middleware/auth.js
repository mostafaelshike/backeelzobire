const jwt = require('jsonwebtoken');
const User = require('../moduels/User');

async function verifyToken(req, res, next) {
  const authorization = req.headers['authorization'] || req.headers['Authorization'];
  
  if (!authorization) {
    return res.status(401).json({ message: "Access denied. No token provided." });
  }

  const parts = authorization.split(' ');
  const token = parts.length === 2 ? parts[1] : parts[0];

  if (!token) {
    return res.status(401).json({ message: "Access denied. Invalid token format." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired token." });
  }
}

function verifyTokenAndAdmin(req, res, next) {
  verifyToken(req, res, () => {
    if (req.user && (req.user.role === 'admin' || req.user.email === 'admin@dashboard.com')) {
      next();
    } else {
      return res.status(403).json({ message: "Admin access required." });
    }
  });
}

module.exports = { verifyToken, verifyTokenAndAdmin };