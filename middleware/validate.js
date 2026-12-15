const validate = (schema) => (req, res, next) => {
  try {
    const parsed = schema.parse(req.body);
    req.body = parsed;
    next();
  } catch (err) {
    if (err.errors) {
      return res.status(400).json({
        message: 'خطأ في التحقق من صحة البيانات (Validation Error)',
        errors: err.errors.map(e => ({
          field: e.path.join('.'),
          message: e.message
        }))
      });
    }
    return res.status(400).json({ message: err.message });
  }
};

module.exports = validate;
