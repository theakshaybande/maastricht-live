import { APP_CONFIG } from '../configuration/appConfig';

export interface FormattedMaastrichtTime {
  time24: string;
  dateShort: string;
  zoneAbbr: string;
  iso: string;
}

export function formatMaastrichtTime(date: Date): FormattedMaastrichtTime {
  const timeFormatter = new Intl.DateTimeFormat(APP_CONFIG.locale, {
    timeZone: APP_CONFIG.timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const dateFormatter = new Intl.DateTimeFormat(APP_CONFIG.locale, {
    timeZone: APP_CONFIG.timezone,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });

  const tzParts = new Intl.DateTimeFormat(APP_CONFIG.locale, {
    timeZone: APP_CONFIG.timezone,
    timeZoneName: 'short',
  }).formatToParts(date);

  const zoneAbbr = tzParts.find((part) => part.type === 'timeZoneName')?.value ?? 'CET';

  return {
    time24: timeFormatter.format(date),
    dateShort: dateFormatter.format(date),
    zoneAbbr,
    iso: date.toISOString(),
  };
}

export function formatLastUpdateTimestamp(isoString: string | null): string {
  if (!isoString) {
    return 'No sync recorded';
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return 'Invalid timestamp';
  }
  const formatted = formatMaastrichtTime(parsed);
  return `${formatted.time24} ${formatted.zoneAbbr}`;
}
