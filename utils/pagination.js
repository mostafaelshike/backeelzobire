const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

function getPagination(req, res) {
  const rawPage = req.query.page;
  const rawLimit = req.query.limit;
  const page = rawPage === undefined ? DEFAULT_PAGE : Number(rawPage);
  const limit = rawLimit === undefined ? DEFAULT_LIMIT : Number(rawLimit);
  const skip = (page - 1) * limit;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > MAX_LIMIT ||
    !Number.isSafeInteger(skip)
  ) {
    res.status(400).json({
      message: `page must be a positive integer and limit must be between 1 and ${MAX_LIMIT}`
    });
    return null;
  }

  return { page, limit, skip };
}

function setPaginationHeaders(res, { page, limit }, hasMore) {
  res.set({
    'X-Page': String(page),
    'X-Limit': String(limit),
    'X-Has-More': String(hasMore)
  });
}

function isPaginationRequested(req) {
  return req.query.page !== undefined || req.query.limit !== undefined;
}

function paginatedResult(data, total, { page, limit }) {
  return {
    data,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    hasMore: page * limit < total
  };
}

module.exports = {
  getPagination,
  setPaginationHeaders,
  isPaginationRequested,
  paginatedResult
};
