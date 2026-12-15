import { ApiError } from '../utils/ApiError.js';

export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(
        new ApiError(
          400,
          'VALIDATION_ERROR',
          'Some fields are invalid',
          details,
        ),
      );
    }

    req.valid = result.data;
    return next();
  };
}

export default validate;
