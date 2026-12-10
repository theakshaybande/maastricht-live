import test from 'node:test';
import assert from 'node:assert/strict';
import { formatLastUpdateTimestamp, formatMaastrichtTime } from '../utilities/time';

test('formatMaastrichtTime formats Europe/Amsterdam local time accurately', () => {
  // Winter UTC time: 12:30:45 UTC = 13:30:45 CET (+01:00)
  const winterDate = new Date('2026-01-15T12:30:45.000Z');
  const formatted = formatMaastrichtTime(winterDate);

  assert.equal(formatted.time24, '13:30:45');
  assert.ok(formatted.dateShort.includes('15'));
  assert.ok(formatted.zoneAbbr.length > 0);
});

test('formatLastUpdateTimestamp handles null, invalid, and valid ISO timestamps', () => {
  assert.equal(formatLastUpdateTimestamp(null), 'No sync recorded');
  assert.equal(formatLastUpdateTimestamp('not-a-date'), 'Invalid timestamp');

  const valid = formatLastUpdateTimestamp('2026-01-15T12:30:45.000Z');
  assert.match(valid, /^13:30:45 /);
});
