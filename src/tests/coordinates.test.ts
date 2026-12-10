import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAASTRICHT_CENTER,
  MAASTRICHT_OPERATIONAL_BOUNDS,
} from '../configuration/maastrichtConfig';
import {
  boundingBoxToMapLibreTuple,
  calculateHaversineKm,
  clampCoordinatesToBounds,
  formatCoordinates,
  isWithinBounds,
} from '../utilities/coordinates';

test('formatCoordinates formats Maastricht center in decimal and DMS', () => {
  const decimal = formatCoordinates(MAASTRICHT_CENTER, 'decimal');
  assert.equal(decimal, '50.8514° N, 5.6910° E');

  const dms = formatCoordinates(MAASTRICHT_CENTER, 'dms');
  assert.match(dms, /^50°51'05\.0"N 5°41'27\.6"E$/);
});

test('isWithinBounds correctly evaluates Maastricht operational envelope', () => {
  assert.equal(isWithinBounds(MAASTRICHT_CENTER, MAASTRICHT_OPERATIONAL_BOUNDS), true);
  assert.equal(
    isWithinBounds({ lat: 52.3676, lng: 4.9041 }, MAASTRICHT_OPERATIONAL_BOUNDS),
    false
  );
});

test('clampCoordinatesToBounds clamps out-of-range points inside operational bounds', () => {
  const clamped = clampCoordinatesToBounds(
    { lat: 55.0, lng: 2.0 },
    MAASTRICHT_OPERATIONAL_BOUNDS
  );
  assert.equal(clamped.lat, MAASTRICHT_OPERATIONAL_BOUNDS.north);
  assert.equal(clamped.lng, MAASTRICHT_OPERATIONAL_BOUNDS.west);
});

test('boundingBoxToMapLibreTuple returns [[west, south], [east, north]]', () => {
  const tuple = boundingBoxToMapLibreTuple(MAASTRICHT_OPERATIONAL_BOUNDS);
  assert.deepEqual(tuple, [
    [MAASTRICHT_OPERATIONAL_BOUNDS.west, MAASTRICHT_OPERATIONAL_BOUNDS.south],
    [MAASTRICHT_OPERATIONAL_BOUNDS.east, MAASTRICHT_OPERATIONAL_BOUNDS.north],
  ]);
});

test('calculateHaversineKm computes distance between Vrijthof and Maastricht Centraal', () => {
  const vrijthof = { lat: 50.8489, lng: 5.6881 };
  const centraal = { lat: 50.8503, lng: 5.7056 };
  const distanceKm = calculateHaversineKm(vrijthof, centraal);
  assert.ok(distanceKm > 1.1 && distanceKm < 1.4, `Expected ~1.24km, got ${distanceKm}`);
});
