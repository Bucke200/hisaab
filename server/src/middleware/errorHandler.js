import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function sendError(res, status, code, message, details, stack) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  if (stack) error.stack = stack;
  return res.status(status).json({ error });
}

function isEmailDuplicateKey(error) {
  if (error?.code !== 11000) return false;
  const keyPattern = error.keyPattern ?? {};
  const keyValue = error.keyValue ?? {};
  return (
    Object.prototype.hasOwnProperty.call(keyPattern, 'email') ||
    Object.prototype.hasOwnProperty.call(keyValue, 'email')
  );
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof ApiError) {
    return sendError(
      res,
      error.status,
      error.code,
      error.message,
      error.details,
    );
  }

  if (error instanceof jwt.TokenExpiredError) {
    return sendError(res, 401, 'TOKEN_EXPIRED', 'Token has expired');
  }

  if (error instanceof jwt.JsonWebTokenError) {
    return sendError(res, 401, 'INVALID_TOKEN', 'Invalid token');
  }

  if (error?.type === 'entity.parse.failed') {
    return sendError(
      res,
      400,
      'MALFORMED_JSON',
      'Malformed JSON in request body',
    );
  }

  if (error?.type === 'entity.too.large') {
    return sendError(
      res,
      413,
      'PAYLOAD_TOO_LARGE',
      'Request body is too large',
    );
  }

  if (
    error?.type === 'charset.unsupported' ||
    error?.type === 'encoding.unsupported' ||
    error?.status === 415
  ) {
    return sendError(
      res,
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Unsupported media type',
    );
  }

  if (error?.name === 'ValidationError') {
    const details = Object.values(error.errors ?? {}).map((item) => ({
      path: item.path,
      message: item.message,
    }));
    return sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Some fields are invalid',
      details,
    );
  }

  if (error?.name === 'CastError') {
    return sendError(res, 400, 'INVALID_ID', 'Invalid id');
  }

  if (isEmailDuplicateKey(error)) {
    return sendError(res, 409, 'EMAIL_TAKEN', 'Email is already registered');
  }

  const headerRequestId = req.get('X-Request-Id');
  const requestId =
    typeof headerRequestId === 'string' &&
    REQUEST_ID_PATTERN.test(headerRequestId)
      ? headerRequestId
      : randomUUID();
  console.error(`[${requestId}] ${req.method} ${req.originalUrl}`, error);

  const stack = env.NODE_ENV === 'production' ? undefined : error?.stack;
  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    'Something went wrong',
    undefined,
    stack,
  );
}

export default errorHandler;
