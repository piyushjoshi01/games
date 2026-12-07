import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { clientOrigins, env } from './config/env';
import { logger } from './config/logger';
import { router } from './routes';
import { apiLimiter } from './middleware/rateLimit';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render/Railway proxies: correct client IPs for rate limiting
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: clientOrigins, credentials: false }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' }, quietReqLogger: true }));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api', apiLimiter, router);
  app.get('/', (_req, res) => { res.json({ name: 'ladder-of-love', env: env.NODE_ENV }); });
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
