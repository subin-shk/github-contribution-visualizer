import { addDays, dateRange, isIsoDate } from '../util/dates.ts';
import { RANGE_DAYS, type ContributionDay, type ContributionSeries, type RangeId } from './types.ts';

/** Coerce any upstream count into a safe, finite, non-negative integer. */
export function sanitizeCount(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

export interface NormalizeInput {
  login: string;
  name: string | null;
  source: ContributionSeries['source'];
  start: string;
  end: string;
  days: ReadonlyArray<{ date: string; count: unknown }>;
  fetchedAt?: string;
}

/**
 * Build a continuous, ascending day series between `start` and `end` (inclusive).
 * Days outside the window are dropped; days absent from the input become zero and
 * are counted in `filledDays`. Duplicate dates keep the larger count.
 */
export function normalizeSeries(input: NormalizeInput): ContributionSeries {
  if (!isIsoDate(input.start) || !isIsoDate(input.end) || input.start > input.end) {
    throw new RangeError(`Invalid date window ${input.start}..${input.end}`);
  }
  const byDate = new Map<string, number>();
  for (const day of input.days) {
    if (!isIsoDate(day.date) || day.date < input.start || day.date > input.end) continue;
    byDate.set(day.date, Math.max(byDate.get(day.date) ?? 0, sanitizeCount(day.count)));
  }
  const days: ContributionDay[] = dateRange(input.start, input.end).map((date) => {
    const count = byDate.get(date);
    return count === undefined ? { date, count: 0, filled: true } : { date, count };
  });
  return finalize({
    login: input.login,
    name: input.name,
    source: input.source,
    days,
    fetchedAt: input.fetchedAt ?? new Date().toISOString(),
  });
}

function finalize(
  s: Omit<ContributionSeries, 'total' | 'max' | 'start' | 'end' | 'filledDays'>,
): ContributionSeries {
  let total = 0;
  let max = 0;
  let filledDays = 0;
  for (const d of s.days) {
    total += d.count;
    if (d.count > max) max = d.count;
    if (d.filled) filledDays++;
  }
  return {
    ...s,
    filledDays,
    total,
    max,
    start: s.days[0]?.date ?? '',
    end: s.days[s.days.length - 1]?.date ?? '',
  };
}

/** Take the most recent window of a series (e.g. 30 days out of a fetched year). */
export function sliceRange(series: ContributionSeries, range: RangeId): ContributionSeries {
  const n = RANGE_DAYS[range];
  if (series.days.length <= n) return series;
  return finalize({ ...series, days: series.days.slice(-n) });
}

/** The UTC window GitHub is queried for: the last 365 days ending today. */
export function yearWindow(now: Date): { start: string; end: string } {
  const end = now.toISOString().slice(0, 10);
  return { start: addDays(end, -(RANGE_DAYS['1y'] - 1)), end };
}
