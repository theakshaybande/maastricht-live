import { Router } from 'express';
import { PHASE_1_ADAPTER_METADATA } from '../../adapters/PlaceholderAdapters.ts';
import { APP_CONFIG } from '../../configuration/appConfig.ts';

export function createStatusRouter(): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({
      application: APP_CONFIG.productName,
      version: APP_CONFIG.version,
      overallStatus: 'not_connected',
      connectedCount: 0,
      totalCount: PHASE_1_ADAPTER_METADATA.length,
      lastSuccessfulUpdate: null,
      adapters: PHASE_1_ADAPTER_METADATA.map((meta) => ({
        id: meta.id,
        name: meta.name,
        provider: meta.provider,
        protocol: meta.protocol,
        status: 'not_connected',
        lastSuccessfulUpdate: null,
      })),
    });
  });

  return router;
}
