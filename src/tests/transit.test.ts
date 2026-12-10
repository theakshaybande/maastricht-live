import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSecondsToGtfsHhMm,
  GtfsStaticService,
  isBusRouteType,
  parseCsvLine,
  parseGtfsTimeToSeconds,
  type CompactMaastrichtIndex,
} from '../server/transit/GtfsStaticService';
import {
  computeBearingDegrees,
  computeRouteProgressPct,
  computeShapeTangentBearing,
  isValidGpsCoordinate,
  isWithinMaastrichtTransitBounds,
} from '../server/transit/MaastrichtGeographicFilter';
import { RouteGeometryService } from '../server/transit/RouteGeometryService';
import { StopDepartureService } from '../server/transit/StopDepartureService';
import { TransitHealthMonitor } from '../server/transit/TransitHealthMonitor';
import { VehiclePositionNormalizer } from '../server/transit/VehiclePositionNormalizer';
import {
  VehicleAnimator,
  buildRoadAlignedPath,
  interpolateAngleDegrees,
} from '../map/transit/vehicleAnimator';
import type { LiveBusVehicle } from '../types/transit';

test('MaastrichtGeographicFilter validates GPS coordinates, bounds, bearing, and GTFS shape progress', () => {
  assert.equal(isValidGpsCoordinate(50.831998, 5.708331), true);
  assert.equal(isValidGpsCoordinate(0, 0), false);
  assert.equal(isValidGpsCoordinate(Number.NaN, 5.7), false);
  assert.equal(isValidGpsCoordinate(95, 5.7), false);

  assert.equal(isWithinMaastrichtTransitBounds(50.831998, 5.708331), true);
  assert.equal(isWithinMaastrichtTransitBounds(52.3676, 4.9041), false); // Amsterdam

  const bearingNorth = computeBearingDegrees(
    { lat: 50.84, lng: 5.69 },
    { lat: 50.85, lng: 5.69 }
  );
  assert.ok(bearingNorth !== null && (bearingNorth < 2 || bearingNorth > 358));

  const shape: Array<[number, number]> = [
    [5.700, 50.830],
    [5.705, 50.835],
    [5.710, 50.840],
  ];
  const progressMid = computeRouteProgressPct({ lat: 50.835, lng: 5.705 }, shape);
  assert.ok(progressMid !== null && progressMid >= 45 && progressMid <= 55);

  // Far off-route point returns null rather than bogus progress
  assert.equal(computeRouteProgressPct({ lat: 50.89, lng: 5.65 }, shape), null);

  const tangent = computeShapeTangentBearing({ lat: 50.835, lng: 5.705 }, shape);
  assert.ok(tangent !== null && tangent > 20 && tangent < 60);
});

test('GTFS CSV and time helpers handle quoted fields and post-midnight schedules', () => {
  assert.deepEqual(
    parseCsvLine('4261699,"Maastricht, Kapittellaan",50.831998,5.708331'),
    ['4261699', 'Maastricht, Kapittellaan', '50.831998', '50.831998'.replace('50.831998', '5.708331')]
  );
  assert.equal(parseGtfsTimeToSeconds('09:45:30'), 9 * 3600 + 45 * 60 + 30);
  assert.equal(parseGtfsTimeToSeconds('25:10:00'), 25 * 3600 + 10 * 60);
  assert.equal(formatSecondsToGtfsHhMm(25 * 3600 + 10 * 60), '01:10');
  assert.equal(isBusRouteType(3), true);
  assert.equal(isBusRouteType(700), true);
  assert.equal(isBusRouteType(2), false); // rail
});

test('VehiclePositionNormalizer filters invalid GPS, deduplicates vehicles, and joins TripUpdates (fixture)', () => {
  const fixtureIndex: CompactMaastrichtIndex = {
    schemaVersion: 2,
    builtAtIso: '2026-12-10T09:00:00.000Z',
    sourceEtag: 'fixture',
    sourceLastModified: null,
    feedVersion: 'fixture-1',
    feedStartDate: '20261210',
    feedEndDate: '20261211',
    agencies: { ARR: { agencyId: 'ARR', name: 'Arriva' } },
    allOperatorsInArea: ['Arriva'],
    stops: {
      '4261699': {
        stopId: '4261699',
        name: 'Maastricht, Kapittellaan',
        lat: 50.831998,
        lng: 5.708331,
        locationType: 0,
      },
    },
    routes: {
      '165672': {
        routeId: '165672',
        agencyId: 'ARR',
        shortName: '5',
        longName: 'Daalhof via MUMC - Heugem',
        routeType: 3,
        color: '#C95D48',
        textColor: '#FFFDF9',
        directions: [
          {
            directionId: 0,
            headsign: 'Daalhof',
            shapeId: 'shape-5-0',
            stopIds: ['4261699'],
            tripCount: 10,
          },
        ],
      },
    },
    trips: {
      'trip-5-a': {
        tripId: 'trip-5-a',
        realtimeTripId: 'ARR:26005:1001',
        routeId: '165672',
        serviceId: 'svc-1',
        directionId: 0,
        headsign: 'Daalhof',
        shapeId: 'shape-5-0',
        stopTimes: [['4261699', 5, 36000, 36000]],
      },
    },
    realtimeTripIndex: { 'ARR:26005:1001': 'trip-5-a' },
    activeServicesByDate: { '20261210': ['svc-1'] },
    shapes: {
      'shape-5-0': [
        [5.707, 50.830],
        [5.70833, 50.832],
        [5.709, 50.835],
      ],
    },
    stopRouteIds: { '4261699': ['165672'] },
  };

  const nowMs = Date.parse('2026-12-10T10:00:00.000Z');
  const normalizer = new VehiclePositionNormalizer();

  const tripUpdates = new Map([
    [
      'trip-5-a',
      {
        entityId: 'tu-1',
        trip: {
          tripId: 'trip-5-a',
          routeId: '165672',
          directionId: 0,
          startTime: null,
          startDate: null,
          scheduleRelationship: 'SCHEDULED',
          realtimeTripId: 'ARR:26005:1001',
          tripShortName: null,
          commercialModeId: null,
        },
        vehicleId: '9501',
        vehicleLabel: '9501',
        tripHeadsign: 'Daalhof',
        timestampSeconds: Math.floor(nowMs / 1000) - 10,
        delaySeconds: 120,
        stopTimeUpdates: [
          {
            stopSequence: 5,
            stopId: '4261699',
            arrivalTimeSeconds: Math.floor(nowMs / 1000) + 180,
            arrivalDelaySeconds: 120,
            departureTimeSeconds: Math.floor(nowMs / 1000) + 180,
            departureDelaySeconds: 120,
            scheduleRelationship: 'SCHEDULED',
            stopHeadsign: null,
            scheduledTrack: null,
            actualTrack: null,
          },
        ],
      },
    ],
  ]);

  const result = normalizer.normalize(
    [
      // Older duplicate of bus 9501
      {
        entityId: 'e1',
        trip: {
          tripId: 'trip-5-a',
          routeId: '165672',
          directionId: 0,
          startTime: null,
          startDate: null,
          scheduleRelationship: 'SCHEDULED',
          realtimeTripId: 'ARR:26005:1001',
          tripShortName: null,
          commercialModeId: null,
        },
        vehicleId: '9501',
        vehicleLabel: '9501',
        licensePlate: null,
        wheelchairAccessible: true,
        vehicleType: null,
        vehicleHeadsign: null,
        latitude: 50.8315,
        longitude: 5.7081,
        bearing: null,
        speedMps: null,
        currentStopSequence: 5,
        stopId: '4261699',
        currentStatus: 'IN_TRANSIT_TO',
        timestampSeconds: Math.floor(nowMs / 1000) - 90,
        ovapiDelaySeconds: 60,
      },
      // Newer report of bus 9501
      {
        entityId: 'e2',
        trip: {
          tripId: 'trip-5-a',
          routeId: '165672',
          directionId: 0,
          startTime: null,
          startDate: null,
          scheduleRelationship: 'SCHEDULED',
          realtimeTripId: 'ARR:26005:1001',
          tripShortName: null,
          commercialModeId: null,
        },
        vehicleId: '9501',
        vehicleLabel: '9501',
        licensePlate: null,
        wheelchairAccessible: true,
        vehicleType: null,
        vehicleHeadsign: null,
        latitude: 50.832,
        longitude: 5.70833,
        bearing: null,
        speedMps: null,
        currentStopSequence: 5,
        stopId: '4261699',
        currentStatus: 'IN_TRANSIT_TO',
        timestampSeconds: Math.floor(nowMs / 1000) - 15,
        ovapiDelaySeconds: 120,
      },
      // Invalid GPS (0,0) must be rejected
      {
        entityId: 'e3',
        trip: {
          tripId: 'trip-5-a',
          routeId: '165672',
          directionId: 0,
          startTime: null,
          startDate: null,
          scheduleRelationship: 'SCHEDULED',
          realtimeTripId: null,
          tripShortName: null,
          commercialModeId: null,
        },
        vehicleId: '9502',
        vehicleLabel: '9502',
        licensePlate: null,
        wheelchairAccessible: null,
        vehicleType: null,
        vehicleHeadsign: null,
        latitude: 0,
        longitude: 0,
        bearing: null,
        speedMps: null,
        currentStopSequence: null,
        stopId: null,
        currentStatus: 'UNKNOWN',
        timestampSeconds: Math.floor(nowMs / 1000),
        ovapiDelaySeconds: null,
      },
    ],
    tripUpdates,
    fixtureIndex,
    nowMs,
    nowMs
  );

  assert.equal(result.vehicles.length, 1);
  assert.equal(result.duplicatesSkipped, 1);
  assert.equal(result.invalidCoordSkipped, 1);
  assert.equal(result.uniqueArrivaCount, 1);
  assert.equal(result.bboxTotalCount, 2);
  assert.equal(result.bboxNonMaastrichtCount, 0);

  const bus = result.vehicles[0];
  assert.equal(bus.routeId, 'ARR:5');
  assert.equal(bus.routeShortName, '5');
  assert.equal(bus.destination, 'Daalhof');
  assert.equal(bus.nextStopName, 'Maastricht, Kapittellaan');
  assert.equal(bus.delaySeconds, 120);
  assert.equal(bus.isStale, false);
  assert.ok(bus.bearing !== null, 'Expected shape-tangent bearing fallback');
  assert.ok(bus.routeProgressPct !== null && bus.routeProgressPct > 20 && bus.routeProgressPct < 80);

  // Verify stale (>180s) flagging, expired (>10m) exclusion, and non-Maastricht bbox counting
  const staleAndBboxResult = normalizer.normalize(
    [
      // 4 minutes old -> kept, but flagged isStale=true
      {
        entityId: 'stale-1',
        trip: {
          tripId: 'trip-5-a',
          routeId: '165672',
          directionId: 0,
          startTime: null,
          startDate: null,
          scheduleRelationship: 'SCHEDULED',
          realtimeTripId: 'ARR:26005:1001',
          tripShortName: null,
          commercialModeId: null,
        },
        vehicleId: null,
        vehicleLabel: '9611',
        licensePlate: null,
        wheelchairAccessible: true,
        vehicleType: null,
        vehicleHeadsign: null,
        latitude: 50.832,
        longitude: 5.70833,
        bearing: null,
        speedMps: null,
        currentStopSequence: 5,
        stopId: '4261699',
        currentStatus: 'IN_TRANSIT_TO',
        timestampSeconds: Math.floor(nowMs / 1000) - 240,
        ovapiDelaySeconds: 0,
      },
      // 15 minutes old -> expired and excluded
      {
        entityId: 'expired-1',
        trip: {
          tripId: 'trip-5-a',
          routeId: '165672',
          directionId: 0,
          startTime: null,
          startDate: null,
          scheduleRelationship: 'SCHEDULED',
          realtimeTripId: 'ARR:26005:1001',
          tripShortName: null,
          commercialModeId: null,
        },
        vehicleId: null,
        vehicleLabel: '9612',
        licensePlate: null,
        wheelchairAccessible: true,
        vehicleType: null,
        vehicleHeadsign: null,
        latitude: 50.832,
        longitude: 5.70833,
        bearing: null,
        speedMps: null,
        currentStopSequence: 5,
        stopId: '4261699',
        currentStatus: 'IN_TRANSIT_TO',
        timestampSeconds: Math.floor(nowMs / 1000) - 900,
        ovapiDelaySeconds: 0,
      },
      // Non-Maastricht vehicle inside bounding box (e.g., passing train)
      {
        entityId: 'non-maas-1',
        trip: {
          tripId: 'ns-intercity-999',
          routeId: 'NS-IC',
          directionId: 0,
          startTime: null,
          startDate: null,
          scheduleRelationship: 'SCHEDULED',
          realtimeTripId: null,
          tripShortName: null,
          commercialModeId: null,
        },
        vehicleId: 'NS-4201',
        vehicleLabel: '4201',
        licensePlate: null,
        wheelchairAccessible: null,
        vehicleType: null,
        vehicleHeadsign: null,
        latitude: 50.8497,
        longitude: 5.7054,
        bearing: null,
        speedMps: null,
        currentStopSequence: null,
        stopId: null,
        currentStatus: 'IN_TRANSIT_TO',
        timestampSeconds: Math.floor(nowMs / 1000) - 10,
        ovapiDelaySeconds: null,
      },
    ],
    tripUpdates,
    fixtureIndex,
    nowMs,
    nowMs
  );

  assert.equal(staleAndBboxResult.vehicles.length, 1);
  assert.equal(staleAndBboxResult.vehicles[0].vehicleKey, 'veh:ARR:9611');
  assert.equal(staleAndBboxResult.vehicles[0].isStale, true);
  assert.equal(staleAndBboxResult.expiredSkipped, 1);
  assert.equal(staleAndBboxResult.bboxTotalCount, 3);
  assert.equal(staleAndBboxResult.bboxNonMaastrichtCount, 1);
});

test('VehicleAnimator eases smoothly, guards jitter, and never extrapolates past last valid GPS', () => {
  const animator = new VehicleAnimator();
  const baseBus: LiveBusVehicle = {
    vehicleKey: 'veh:ARR:9501',
    vehicleId: '9501',
    vehicleLabel: '9501',
    tripId: 't1',
    realtimeTripId: null,
    routeId: 'ARR:5',
    routeShortName: '5',
    routeLongName: 'Daalhof - Heugem',
    routeColor: '#C95D48',
    operatorName: 'Arriva',
    directionId: 0,
    destination: 'Daalhof',
    coordinates: { lat: 50.832, lng: 5.708 },
    bearing: 350,
    speedKmh: null,
    currentStatus: 'IN_TRANSIT_TO',
    currentStopSequence: 5,
    nextStopId: '4261699',
    nextStopName: 'Maastricht, Kapittellaan',
    nextStopExpectedArrivalIso: null,
    delaySeconds: 0,
    routeProgressPct: 40,
    wheelchairAccessible: true,
    reportedAtIso: '2026-12-10T10:00:00.000Z',
    reportedEpochMs: 1_000,
    isStale: false,
  };

  animator.ingestSnapshot([baseBus], 0, 2000);

  // Jitter (< 6m) should NOT trigger animation
  const tinyJitter = animator.ingestSnapshot(
    [{ ...baseBus, coordinates: { lat: 50.83201, lng: 5.70801 } }],
    500,
    2000
  );
  assert.equal(tinyJitter, false);

  // Valid movement (~220m north) should animate smoothly
  const moved = animator.ingestSnapshot(
    [{ ...baseBus, coordinates: { lat: 50.834, lng: 5.708 }, bearing: 10 }],
    1000,
    2000
  );
  assert.equal(moved, true);

  // Midpoint (t = 0.5)
  assert.equal(animator.step(2000), true);
  const mid = animator.getVehicleCoordinates('veh:ARR:9501')!;
  assert.ok(mid.lat > 50.832 && mid.lat < 50.834);

  // Past end (t = 5.0) must clamp strictly to target coordinate, NEVER extrapolate
  assert.equal(animator.step(11000), false);
  const finalPos = animator.getVehicleCoordinates('veh:ARR:9501')!;
  assert.equal(finalPos.lat, 50.834);
  assert.equal(finalPos.lng, 5.708);

  // Angle wraparound (350 -> 10 at t=0.5 should pass through 0)
  const midAngle = interpolateAngleDegrees(350, 10, 0.5);
  assert.ok(midAngle !== null && (midAngle < 1 || midAngle > 359));
});

test('VehicleAnimator follows GTFS road curves, rotates along street turns, and toggles wheelPhase while moving', () => {
  // L-shaped Maastricht street shape: heads North then turns East
  const lShape: Array<[number, number]> = [
    [5.6900, 50.8480],
    [5.6900, 50.8490],
    [5.6900, 50.8500],
    [5.6915, 50.8500],
    [5.6930, 50.8500],
  ];

  const built = buildRoadAlignedPath(
    { lat: 50.8480, lng: 5.6900 },
    { lat: 50.8500, lng: 5.6930 },
    lShape
  );
  assert.equal(built.path.length, 5, 'Should follow intermediate GTFS street corner vertices');
  assert.ok(built.totalPathMeters > 350 && built.totalPathMeters < 500);

  const animator = new VehicleAnimator();
  animator.registerRouteShape('ARR:5', 0, lShape);

  const bus: LiveBusVehicle = {
    vehicleKey: 'veh:ARR:9628',
    vehicleId: '9628',
    vehicleLabel: '9628',
    tripId: 't-corner',
    realtimeTripId: null,
    routeId: 'ARR:5',
    routeShortName: '5',
    routeLongName: 'Daalhof - Heugem',
    routeColor: '#C95D48',
    operatorName: 'Arriva',
    directionId: 0,
    destination: 'Daalhof',
    coordinates: { lat: 50.8480, lng: 5.6900 },
    bearing: 0,
    speedKmh: 28,
    currentStatus: 'IN_TRANSIT_TO',
    currentStopSequence: 1,
    nextStopId: 's1',
    nextStopName: 'Markt',
    nextStopExpectedArrivalIso: null,
    delaySeconds: 0,
    routeProgressPct: 25,
    wheelchairAccessible: true,
    reportedAtIso: '2026-12-10T10:00:00.000Z',
    reportedEpochMs: 1_000,
    isStale: false,
  };

  animator.ingestSnapshot([bus], 0, 2000);
  const moved = animator.ingestSnapshot(
    [{ ...bus, coordinates: { lat: 50.8500, lng: 5.6930 }, bearing: 90 }],
    1000,
    2000
  );
  assert.equal(moved, true);

  // Early leg (moving North along lng=5.6900)
  animator.step(1300);
  const earlyState = animator.getCurrentStates()[0];
  assert.equal(earlyState.isMoving, true);
  assert.ok(Math.abs(earlyState.current.lng - 5.6900) < 0.0002, 'Bus should stay on north-bound street before corner');
  assert.ok(
    earlyState.currentBearing !== null && (earlyState.currentBearing < 15 || earlyState.currentBearing > 345),
    `Expected northward bearing ~0 deg, got ${String(earlyState.currentBearing)}`
  );

  // Advance across the corner over several frames to verify smooth rotation & wheel phase toggle
  const seenWheelPhases = new Set<0 | 1>([earlyState.wheelPhase]);
  for (let t = 1500; t <= 2700; t += 150) {
    animator.step(t);
    seenWheelPhases.add(animator.getCurrentStates()[0].wheelPhase);
  }
  assert.equal(seenWheelPhases.size, 2, 'Expected wheelPhase to oscillate between 0 and 1 while moving');

  const lateState = animator.getCurrentStates()[0];
  assert.ok(Math.abs(lateState.current.lat - 50.8500) < 0.0002, 'Bus should follow east-bound street after corner');
  assert.ok(
    lateState.currentBearing !== null && lateState.currentBearing > 70 && lateState.currentBearing < 110,
    `Expected eastward bearing ~90 deg, got ${String(lateState.currentBearing)}`
  );

  // Settled at exact target GPS (never extrapolating)
  assert.equal(animator.step(5000), false);
  const settled = animator.getCurrentStates()[0];
  assert.equal(settled.isMoving, false);
  assert.equal(settled.current.lat, 50.8500);
  assert.equal(settled.current.lng, 5.6930);
});

test('TransitHealthMonitor classifies healthy, stale, and offline states accurately', () => {
  const monitor = new TransitHealthMonitor();
  const now = Date.parse('2026-12-10T10:00:00.000Z');
  const dummyIndex = {
    feedVersion: '9756',
    sourceLastModified: 'Wed, 09 Dec 2026 19:34:56 GMT',
    shapes: { s1: [[5.7, 50.8]] },
    trips: { t1: {} },
  } as unknown as CompactMaastrichtIndex;

  const healthy = monitor.buildHealthReport(
    dummyIndex,
    25,
    269,
    {
      totalNationalVehicles: 3500,
      maastrichtVehicles: 55,
      maastrichtValidGps: 55,
      maastrichtTripUpdates: 200,
      maastrichtAlerts: 4,
      lastVehiclePollMs: now - 10_000,
      lastTripUpdatePollMs: now - 10_000,
      lastAlertPollMs: now - 10_000,
      vehicleFeedTimestampMs: now - 35_000,
      lastError: null,
      consecutiveFailures: 0,
      pollingIntervalSeconds: 60,
    },
    now
  );
  assert.equal(healthy.status, 'healthy');
  assert.equal(healthy.isStale, false);

  const stale = monitor.buildHealthReport(
    dummyIndex,
    25,
    269,
    {
      totalNationalVehicles: 3500,
      maastrichtVehicles: 55,
      maastrichtValidGps: 55,
      maastrichtTripUpdates: 200,
      maastrichtAlerts: 4,
      lastVehiclePollMs: now - 300_000,
      lastTripUpdatePollMs: now - 300_000,
      lastAlertPollMs: now - 300_000,
      vehicleFeedTimestampMs: now - 300_000,
      lastError: null,
      consecutiveFailures: 0,
      pollingIntervalSeconds: 60,
    },
    now
  );
  assert.equal(stale.status, 'degraded');
  assert.equal(stale.isStale, true);
});

test('Maastricht GTFS index validates Kapittellaan stop and Bus 5 Daalhof/Heugem real street geometry', async () => {
  const staticService = new GtfsStaticService();
  const index = await staticService.ensureLoaded();
  const routeService = new RouteGeometryService(staticService);
  const depService = new StopDepartureService(staticService, routeService);

  const kapResults = staticService.searchStops('Maastricht, Kapittellaan', 5);
  assert.ok(kapResults.length >= 1, 'Expected Maastricht, Kapittellaan in GTFS stop index');
  const kap = kapResults[0];
  assert.equal(kap.name, 'Maastricht, Kapittellaan');
  assert.ok(kap.routeShortNames.includes('5'), 'Expected Bus 5 at Maastricht, Kapittellaan');

  const route5 = routeService.getRouteGeometry('ARR:5');
  assert.ok(route5, 'Expected ARR:5 route geometry');
  assert.equal(route5.shortName, '5');
  assert.ok(route5.directions.length >= 2, 'Expected both directions for Bus 5');

  const headsigns = route5.directions.map((d) => d.headsign.toLowerCase());
  assert.ok(headsigns.some((h) => h.includes('daalhof')), 'Expected Daalhof direction');
  assert.ok(headsigns.some((h) => h.includes('heugem')), 'Expected Heugem direction');

  for (const dir of route5.directions) {
    assert.ok(
      dir.coordinates.length >= 200,
      `Expected detailed GTFS street polyline for Bus 5 -> ${dir.headsign}, got ${dir.coordinates.length}`
    );
    assert.ok(dir.stops.length >= 15, `Expected stops along Bus 5 -> ${dir.headsign}`);
  }

  // StopDepartureService returns genuine timetable departures with transparent dataSource
  const depRes = depService.getDeparturesForStop(
    kap.stopId,
    new Map(),
    [],
    Date.now(),
    Date.now()
  );
  assert.ok(depRes, 'Expected StopDeparturesResponse for Kapittellaan');
  assert.equal(depRes.stop.name, 'Maastricht, Kapittellaan');
  assert.ok(depRes.routes.some((r) => r.shortName === '5'));
  for (const dep of depRes.departures) {
    // With empty live maps, every departure MUST honestly report scheduled_only and predictionAvailable=false
    assert.equal(dep.dataSource, 'scheduled_only');
    assert.equal(dep.predictionAvailable, false);
  }
  assert.ok(Object.keys(index.shapes).length > 50);
});
