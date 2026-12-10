import { Router } from 'express';
import { getOvapiRealtimeService, type OvapiRealtimeService } from '../transit/OvapiRealtimeService.ts';
import { isValidGpsCoordinate } from '../transit/MaastrichtGeographicFilter.ts';

const SAFE_ID_PATTERN = /^[A-Za-z0-9:._-]{1,64}$/;

export function createTransitRouter(service?: OvapiRealtimeService): Router {
  const router = Router();
  const transit = service ?? getOvapiRealtimeService();

  // GET /api/transit/health
  router.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(transit.getHealth());
  });

  // GET /api/transit/vehicles?routeId=ARR:5
  router.get('/vehicles', (req, res) => {
    const rawRouteId = typeof req.query.routeId === 'string' ? req.query.routeId.trim() : '';
    if (rawRouteId && !SAFE_ID_PATTERN.test(rawRouteId)) {
      res.status(400).json({ error: 'Invalid routeId parameter.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=15');
    res.json(transit.getVehiclesResponse(rawRouteId || undefined));
  });

  // GET /api/transit/routes
  router.get('/routes', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({
      routes: transit.listRoutes(),
      health: transit.getHealth(),
    });
  });

  // GET /api/transit/routes/:routeId
  router.get('/routes/:routeId', (req, res) => {
    const routeId = req.params.routeId.trim();
    if (!SAFE_ID_PATTERN.test(routeId)) {
      res.status(400).json({ error: 'Invalid route identifier.' });
      return;
    }
    const geometry = transit.getRouteGeometry(routeId);
    if (!geometry) {
      res.status(404).json({ error: 'Route not found in Maastricht GTFS index.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(geometry);
  });

  // GET /api/transit/stops/search?q=Kapittellaan
  router.get('/stops/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 1 || q.length > 80) {
      res.status(400).json({ error: 'Search query must be between 1 and 80 characters.' });
      return;
    }
    const stops = transit.searchStops(q, 12);
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ query: q, stops });
  });

  // GET /api/transit/stops/nearby?lat=50.8514&lng=5.6910
  router.get('/stops/nearby', (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!isValidGpsCoordinate(lat, lng)) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }
    const radiusRaw = Number(req.query.radius ?? 900);
    const radius = Number.isFinite(radiusRaw)
      ? Math.max(100, Math.min(3000, Math.round(radiusRaw)))
      : 900;
    const stops = transit.findNearbyStops(lat, lng, radius, 10);
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ stops });
  });

  // GET /api/transit/stops/:stopId/departures
  router.get('/stops/:stopId/departures', (req, res) => {
    const stopId = req.params.stopId.trim();
    if (!SAFE_ID_PATTERN.test(stopId)) {
      res.status(400).json({ error: 'Invalid stop identifier.' });
      return;
    }
    const departures = transit.getStopDepartures(stopId);
    if (!departures) {
      res.status(404).json({ error: 'Bus stop not found in Maastricht GTFS index.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(departures);
  });

  // GET /api/transit/alerts
  router.get('/alerts', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ alerts: transit.getAlerts() });
  });

  return router;
}
