/**
 * Time-zone engine. All zone math goes through Intl (backed by the IANA tz database), so
 * daylight-saving transitions and odd offsets (e.g. Asia/Kathmandu, UTC+5:45) are handled
 * by the platform rather than by hand-rolled offset tables.
 */

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'shortOffset',
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.length === 0 || timeZone.length > 64) return false;
  if (!/^[A-Za-z0-9_+\-/]+$/.test(timeZone)) return false;
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export interface ZonedTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** e.g. "GMT+5:45", "GMT-4", "GMT". */
  offset: string;
}

export function zonedTime(date: Date, timeZone: string): ZonedTime {
  const parts = formatter(timeZone).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
    second: Number(get('second')),
    offset: get('timeZoneName') || 'GMT',
  };
}

/** Local wall-clock hour as a decimal, e.g. 13.5 for 13:30. */
export function localHour(date: Date, timeZone: string): number {
  const t = zonedTime(date, timeZone);
  return t.hour + t.minute / 60 + t.second / 3600;
}

export function formatZoned(date: Date, timeZone: string): string {
  const t = zonedTime(date, timeZone);
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')} ${t.offset}`;
}

/** All IANA zones the runtime knows, with a small fallback for older engines. */
export function listTimeZones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  try {
    const zones = intl.supportedValuesOf?.('timeZone');
    if (zones?.length) return zones.includes('UTC') ? zones : ['UTC', ...zones];
  } catch {
    // fall through
  }
  return ['UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Kathmandu', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];
}
