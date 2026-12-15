import { ApiError } from '../utils/ApiError.js';

const PROTECTED_METHODS = new Set(['POST', 'PATCH', 'DELETE']);
const CSRF_HEADER_VALUE = 'hisaab';

export function requireCsrfHeader(req, res, next) {
  if (
    PROTECTED_METHODS.has(req.method) &&
    req.get('X-Requested-With') !== CSRF_HEADER_VALUE
  ) {
    return next(
      new ApiError(
        403,
        'CSRF_HEADER_MISSING',
        'Missing or invalid X-Requested-With header',
      ),
    );
  }
  return next();
}

export default requireCsrfHeader;
