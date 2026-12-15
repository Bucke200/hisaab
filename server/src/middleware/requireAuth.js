import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { isObjectIdString } from '../utils/objectId.js';

export const AUTH_COOKIE_NAME = 'hisaab_token';

export function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    return next(
      new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required'),
    );
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
    if (
      !payload ||
      typeof payload !== 'object' ||
      !isObjectIdString(payload.sub)
    ) {
      return next(new ApiError(401, 'INVALID_TOKEN', 'Invalid token'));
    }
    req.userId = payload.sub;
    return next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return next(new ApiError(401, 'TOKEN_EXPIRED', 'Token has expired'));
    }
    if (error instanceof jwt.JsonWebTokenError) {
      return next(new ApiError(401, 'INVALID_TOKEN', 'Invalid token'));
    }
    return next(error);
  }
}

export default requireAuth;
