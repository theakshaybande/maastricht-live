import { Router } from 'express';
import { APP_CONFIG } from '../../configuration/appConfig.ts';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const geocodingEnabled = process.env.GEOCODING_ENABLED !== 'false';
    res.json({
      status: 'ok',
      application: APP_CONFIG.productName,
      brand: APP_CONFIG.parentBrand,
      version: APP_CONFIG.version,
      phase: APP_CONFIG.phase,
      timestamp: new Date().toISOString(),
      geocoding: {
        enabled: geocodingEnabled,
        provider: geocodingEnabled ? 'OpenStreetMap Nominatim' : 'Disabled',
      },
    });
  });

  return router;
}
