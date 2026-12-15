import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { requireCsrfHeader } from './middleware/requireCsrfHeader.js';
import routes from './routes/index.js';

function jsonMorganFormat(tokens, req, res) {
  return JSON.stringify({
    method: tokens.method(req, res),
    path: tokens.url(req, res),
    status: Number(tokens.status(req, res)),
    responseTimeMs: Number(tokens['response-time'](req, res)),
    contentLength: tokens.res(req, res, 'content-length'),
  });
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  if (env.NODE_ENV === 'production') {
    app.use(morgan(jsonMorganFormat));
  } else if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }
  app.use(cookieParser());
  app.use(express.json({ limit: '10kb' }));
  app.use(requireCsrfHeader);
  app.use('/api', routes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
