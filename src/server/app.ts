import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { securityHeadersMiddleware } from './middleware/security.ts';
import { createGeocodeRouter } from './routes/geocode.ts';
import { createHealthRouter } from './routes/health.ts';
import { createStatusRouter } from './routes/status.ts';
import { createTransitRouter } from './routes/transit.ts';

export function createApiApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', createHealthRouter());
  app.use('/api', createStatusRouter());
  app.use('/api', createGeocodeRouter());
  app.use('/api/transit', createTransitRouter());

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}
