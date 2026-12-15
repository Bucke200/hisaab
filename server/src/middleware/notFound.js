import { ApiError } from '../utils/ApiError.js';

export function notFound(req, res, next) {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', 'Route not found'));
}

export default notFound;
