import fsp from 'node:fs/promises';
import path from 'node:path';
import { GtfsRealtimeDecoder } from './GtfsRealtimeDecoder';
import { GtfsStaticService, OVAPI_USER_AGENT } from './GtfsStaticService';
import { isValidGpsCoordinate, isWithinMaastrichtTransitBounds } from './MaastrichtGeographicFilter';

async function fetchBuffer(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { headers: { 'User-Agent': OVAPI_USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function runAudit(): Promise<void> {
  const t0 = Date.now();
  const staticService = new GtfsStaticService();
  console.log('1) Loading / building compact Maastricht GTFS static index...');
  const index = await staticService.ensureLoaded();
  const indexStat = await fsp.stat(
    path.resolve(process.cwd(), '.cache/maastricht-gtfs/maastricht-index.json')
  );
  console.log(
    `   Built/loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s | Compact cache size: ${(indexStat.size / 1024 / 1024).toFixed(2)} MB`
  );
  console.log('   Feed version:', index.feedVersion, '| Last-Modified:', index.sourceLastModified);
  console.log('   All operators in Maastricht area:', index.allOperatorsInArea);
  console.log('   Bus agencies:', Object.values(index.agencies).map((a) => `${a.agencyId}:${a.name}`));
  console.log('   Maastricht bus routes:', Object.keys(index.routes).length);
  console.log('   Maastricht bus stops (raw quays + parents):', Object.keys(index.stops).length);
  console.log('   Maastricht grouped bus stops:', staticService.getGroupedStops().length);
  console.log('   Maastricht bus trips (rolling window):', Object.keys(index.trips).length);
  console.log('   Maastricht bus shapes:', Object.keys(index.shapes).length);

  console.log('\n2) Auditing Maastricht, Kapittellaan...');
  const kapMatches = staticService.searchStops('Kapittellaan', 10);
  for (const s of kapMatches) {
    console.log('   STOP:', JSON.stringify(s));
  }

  console.log('\n3) Auditing Bus 5...');
  const routes = staticService.listRoutes();
  const route5List = routes.filter((r) => r.shortName === '5');
  for (const r of route5List) {
    console.log('   ROUTE 5:', r.routeId, '|', r.operatorName, '|', r.shortName, '|', r.longName);
    for (const d of r.directions) {
      const pts = d.shapeId ? index.shapes[d.shapeId]?.length ?? 0 : 0;
      console.log(
        `     dir=${d.directionId} headsign="${d.headsign}" shapeId=${d.shapeId} shapePts=${pts} stops=${d.stopIds.length} trips=${d.tripCount}`
      );
    }
  }

  console.log('\n4) Listing first 25 Maastricht bus routes:');
  for (const r of routes.slice(0, 25)) {
    console.log(
      `   [${r.shortName}] id=${r.routeId} (${r.operatorName}) -> ${r.directions.map((d) => d.headsign).join(' / ')}`
    );
  }

  console.log('\n5) Fetching & decoding live OVapi GTFS-Realtime feeds...');
  const decoder = new GtfsRealtimeDecoder();
  const [vpBuf, tuBuf, alBuf] = await Promise.all([
    fetchBuffer('https://gtfs.ovapi.nl/nl/vehiclePositions.pb'),
    fetchBuffer('https://gtfs.ovapi.nl/nl/tripUpdates.pb'),
    fetchBuffer('https://gtfs.ovapi.nl/nl/alerts.pb'),
  ]);

  const [vpFeed, tuFeed, alFeed] = await Promise.all([
    decoder.decodeVehiclePositions(vpBuf),
    decoder.decodeTripUpdates(tuBuf),
    decoder.decodeAlerts(alBuf),
  ]);

  console.log(
    `   VehiclePositions: ${vpFeed.entities.length} national | feedTimestamp=${vpFeed.feedTimestampSeconds ? new Date(vpFeed.feedTimestampSeconds * 1000).toISOString() : 'none'}`
  );
  console.log(`   TripUpdates: ${tuFeed.entities.length} national`);
  console.log(`   Alerts: ${alFeed.entities.length} national`);

  const maastrichtVehicles = [];
  let maastrichtValidGps = 0;
  let route5LiveCount = 0;
  const route5Ids = new Set(route5List.map((r) => r.routeId));

  for (const vp of vpFeed.entities) {
    const tripId =
      (vp.trip?.tripId && index.trips[vp.trip.tripId] ? vp.trip.tripId : null) ??
      (vp.trip?.realtimeTripId ? index.realtimeTripIndex[vp.trip.realtimeTripId] ?? null : null);
    const staticTrip = tripId ? index.trips[tripId] : undefined;
    const routeId = staticTrip?.routeId ?? (vp.trip?.routeId && index.routes[vp.trip.routeId] ? vp.trip.routeId : null);
    const hasValidGps = isValidGpsCoordinate(vp.latitude, vp.longitude);
    const inBox = hasValidGps && isWithinMaastrichtTransitBounds(vp.latitude!, vp.longitude!);

    if (routeId || inBox) {
      maastrichtVehicles.push({ vp, staticTrip, routeId, hasValidGps, inBox });
      if (hasValidGps) maastrichtValidGps += 1;
      if (routeId && route5Ids.has(routeId)) route5LiveCount += 1;
    }
  }

  console.log(
    `   Maastricht matched vehicles: ${maastrichtVehicles.length} (valid GPS: ${maastrichtValidGps}, live Bus 5: ${route5LiveCount})`
  );
  for (const sample of maastrichtVehicles.slice(0, 12)) {
    const r = sample.routeId ? index.routes[sample.routeId] : null;
    console.log(
      `     veh=${sample.vp.vehicleId ?? sample.vp.vehicleLabel ?? sample.vp.entityId} line=${r?.shortName ?? '?'} routeId=${sample.routeId ?? 'none'} tripId=${sample.vp.trip?.tripId ?? 'none'} rtTrip=${sample.vp.trip?.realtimeTripId ?? 'none'} gps=(${sample.vp.latitude?.toFixed(5)},${sample.vp.longitude?.toFixed(5)}) bearing=${sample.vp.bearing} speed=${sample.vp.speedMps} delay=${sample.vp.ovapiDelaySeconds} status=${sample.vp.currentStatus}`
    );
  }

  let maastrichtTripUpdates = 0;
  let route5TripUpdates = 0;
  for (const tu of tuFeed.entities) {
    const tripId =
      (tu.trip?.tripId && index.trips[tu.trip.tripId] ? tu.trip.tripId : null) ??
      (tu.trip?.realtimeTripId ? index.realtimeTripIndex[tu.trip.realtimeTripId] ?? null : null);
    const staticTrip = tripId ? index.trips[tripId] : undefined;
    const routeId = staticTrip?.routeId ?? (tu.trip?.routeId && index.routes[tu.trip.routeId] ? tu.trip.routeId : null);
    if (routeId) {
      maastrichtTripUpdates += 1;
      if (route5Ids.has(routeId)) route5TripUpdates += 1;
    }
  }

  let maastrichtAlerts = 0;
  for (const al of alFeed.entities) {
    const hitsRoute = al.routeIds.some((id) => Boolean(index.routes[id]));
    const hitsStop = al.stopIds.some((id) => Boolean(index.stops[id]));
    if (hitsRoute || hitsStop) {
      maastrichtAlerts += 1;
      console.log(`   ALERT: [${al.effect}] ${al.headerText}`);
    }
  }

  console.log(`   Maastricht TripUpdates: ${maastrichtTripUpdates} (Route 5: ${route5TripUpdates})`);
  console.log(`   Maastricht Alerts: ${maastrichtAlerts}`);
}

runAudit().catch((err) => {
  console.error('Audit failed:', err);
  process.exit(1);
});
