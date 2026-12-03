import { describe, expect, it } from 'vitest';
import { cloneDefaults, type WorldConfig } from '../src/lib/config/schema.ts';
import { isDaytime, nextTransition, phaseProgress, resolveClock } from '../src/lib/theme/mode.ts';
import { formatZoned, isValidTimeZone, localHour, zonedTime } from '../src/lib/theme/timezone.ts';

const auto = (patch: Partial<WorldConfig> = {}): WorldConfig => ({ ...cloneDefaults(), theme: 'auto', dayStart: 6, nightStart: 18, ...patch });

describe('isDaytime', () => {
  it('uses [dayStart, nightStart) for normal days', () => {
    expect(isDaytime(5.99, 6, 18)).toBe(false);
    expect(isDaytime(6, 6, 18)).toBe(true);
    expect(isDaytime(17.99, 6, 18)).toBe(true);
    expect(isDaytime(18, 6, 18)).toBe(false);
  });
  it('wraps past midnight when day starts after night', () => {
    expect(isDaytime(23, 20, 4)).toBe(true);
    expect(isDaytime(2, 20, 4)).toBe(true);
    expect(isDaytime(12, 20, 4)).toBe(false);
  });
  it('treats equal hours as always day', () => {
    expect(isDaytime(3, 9, 9)).toBe(true);
  });
  it('reports progress through the current phase', () => {
    expect(phaseProgress(6, 6, 18)).toBe(0);
    expect(phaseProgress(12, 6, 18)).toBe(0.5);
    expect(phaseProgress(0, 6, 18)).toBe(0.5); // night 18→06, midnight is halfway
  });
});

describe('time zones', () => {
  it('validates IANA names', () => {
    expect(isValidTimeZone('Asia/Kathmandu')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isValidTimeZone('Asia/Kathmandu"><script>')).toBe(false);
    expect(isValidTimeZone(42)).toBe(false);
  });

  it('handles the +05:45 offset of Asia/Kathmandu', () => {
    const t = zonedTime(new Date('2026-06-01T00:20:00Z'), 'Asia/Kathmandu');
    expect([t.hour, t.minute]).toEqual([6, 5]);
    expect(t.offset).toBe('GMT+5:45');
    expect(formatZoned(new Date('2026-06-01T00:20:00Z'), 'Asia/Kathmandu')).toBe('06:05 GMT+5:45');
  });

  it('applies daylight saving time (America/New_York, spring forward 2026-03-08)', () => {
    // Same UTC instant on consecutive days lands an hour apart in local time.
    expect(localHour(new Date('2026-03-07T10:30:00Z'), 'America/New_York')).toBe(5.5); // EST, UTC-5
    expect(localHour(new Date('2026-03-08T10:30:00Z'), 'America/New_York')).toBe(6.5); // EDT, UTC-4
  });

  it('applies daylight saving time (Europe/London, fall back 2026-10-25)', () => {
    expect(localHour(new Date('2026-10-24T17:30:00Z'), 'Europe/London')).toBe(18.5); // BST
    expect(localHour(new Date('2026-10-25T17:30:00Z'), 'Europe/London')).toBe(17.5); // GMT
  });
});

describe('resolveClock', () => {
  it('returns fixed modes unchanged', () => {
    expect(resolveClock({ ...auto(), theme: 'day' }, new Date()).mode).toBe('day');
    expect(resolveClock({ ...auto(), theme: 'night' }, new Date()).mode).toBe('night');
  });

  it('decides Auto in the configured zone, not UTC', () => {
    const instant = new Date('2026-06-01T00:20:00Z'); // 00:20 UTC = 06:05 in Kathmandu
    expect(resolveClock(auto({ timeZone: 'UTC' }), instant).mode).toBe('night');
    expect(resolveClock(auto({ timeZone: 'Asia/Kathmandu' }), instant).mode).toBe('day');
  });

  it('flips with DST: the same UTC time is night before and day after the change', () => {
    const cfg = auto({ timeZone: 'America/New_York' });
    expect(resolveClock(cfg, new Date('2026-03-07T10:30:00Z')).mode).toBe('night');
    expect(resolveClock(cfg, new Date('2026-03-08T10:30:00Z')).mode).toBe('day');
  });

  it('lets the preview override the hour', () => {
    const cfg = auto({ timeZone: 'Asia/Kathmandu' });
    expect(resolveClock(cfg, new Date('2026-06-01T00:20:00Z'), 22).mode).toBe('night');
    expect(resolveClock(cfg, new Date('2026-06-01T00:20:00Z'), 9).mode).toBe('day');
  });
});

describe('nextTransition', () => {
  it('finds the next flip in local time, respecting DST', () => {
    // 23:00 EST on Mar 7. Clocks spring forward overnight, so 06:00 EDT is 10:00Z (not 11:00Z).
    const flip = nextTransition(auto({ timeZone: 'America/New_York' }), new Date('2026-03-08T04:00:00Z'));
    expect(flip?.toISOString()).toBe('2026-03-08T10:00:00.000Z');
  });

  it('handles half-hour-plus offsets', () => {
    // 17:00 in Kathmandu → night at 18:00 local = 12:15Z.
    const flip = nextTransition(auto({ timeZone: 'Asia/Kathmandu' }), new Date('2026-06-01T11:15:00Z'));
    expect(flip?.toISOString()).toBe('2026-06-01T12:15:00.000Z');
  });

  it('is null for fixed themes and degenerate hours', () => {
    expect(nextTransition({ ...auto(), theme: 'night' }, new Date())).toBeNull();
    expect(nextTransition(auto({ dayStart: 7, nightStart: 7 }), new Date())).toBeNull();
  });
});
