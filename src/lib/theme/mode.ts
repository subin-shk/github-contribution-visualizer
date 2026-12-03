import type { WorldConfig } from '../config/schema.ts';
import { localHour } from './timezone.ts';

export type ThemeMode = 'day' | 'night';

/** The resolved lighting state a renderer draws with. */
export interface ClockState {
  mode: ThemeMode;
  /** 0–1 progress through the current day or night phase (drives sun/moon position). */
  progress: number;
  /** Local decimal hour in the configured zone, when the theme is automatic. */
  localHour: number | null;
  /** How the mode was decided, for UI copy. */
  reason: 'fixed' | 'auto';
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * Day when the local hour falls in [dayStart, nightStart), wrapping past midnight when
 * dayStart > nightStart. Equal hours mean "always day".
 */
export function isDaytime(hour: number, dayStart: number, nightStart: number): boolean {
  if (dayStart === nightStart) return true;
  const h = mod(hour, 24);
  return dayStart < nightStart ? h >= dayStart && h < nightStart : h >= dayStart || h < nightStart;
}

/** Fraction of the way through the current phase (day or night). */
export function phaseProgress(hour: number, dayStart: number, nightStart: number): number {
  if (dayStart === nightStart) return mod(hour, 24) / 24;
  const day = isDaytime(hour, dayStart, nightStart);
  const start = day ? dayStart : nightStart;
  const end = day ? nightStart : dayStart;
  const length = mod(end - start, 24) || 24;
  return Math.min(1, Math.max(0, mod(hour - start, 24) / length));
}

/**
 * Resolve the theme for a moment in time. `hourOverride` lets the UI preview an arbitrary
 * local time in the configured zone instead of "now".
 */
export function resolveClock(
  config: Pick<WorldConfig, 'theme' | 'timeZone' | 'dayStart' | 'nightStart' | 'lightDirection'>,
  now: Date,
  hourOverride?: number | null,
): ClockState {
  if (config.theme !== 'auto') {
    return {
      mode: config.theme,
      progress: config.lightDirection === 'left' ? 0.22 : 0.78,
      localHour: null,
      reason: 'fixed',
    };
  }
  const hour = hourOverride ?? localHour(now, config.timeZone);
  return {
    mode: isDaytime(hour, config.dayStart, config.nightStart) ? 'day' : 'night',
    progress: phaseProgress(hour, config.dayStart, config.nightStart),
    localHour: hour,
    reason: 'auto',
  };
}

/**
 * The next instant the automatic theme flips, searched minute by minute (DST-safe because each
 * step re-derives the wall clock through Intl). Returns null for fixed themes or no flip in 26h.
 */
export function nextTransition(
  config: Pick<WorldConfig, 'theme' | 'timeZone' | 'dayStart' | 'nightStart'>,
  now: Date,
): Date | null {
  if (config.theme !== 'auto' || config.dayStart === config.nightStart) return null;
  const current = isDaytime(localHour(now, config.timeZone), config.dayStart, config.nightStart);
  const start = Math.floor(now.getTime() / 60_000) * 60_000;
  for (let i = 1; i <= 26 * 60; i++) {
    const t = new Date(start + i * 60_000);
    if (isDaytime(localHour(t, config.timeZone), config.dayStart, config.nightStart) !== current) return t;
  }
  return null;
}
