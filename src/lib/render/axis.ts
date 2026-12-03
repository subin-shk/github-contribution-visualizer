import type { RangeId } from '../contributions/types.ts';
import { formatShortDate, monthShort } from '../util/dates.ts';

export interface DateTick {
  index: number;
  date: string;
  label: string;
}

/**
 * Axis ticks shared by both renderers: month starts for a year, weekly dates (aligned to the
 * last day) for 30 days. Ticks too close to the left edge are dropped to avoid clipped labels.
 */
export function dateTicks(dates: readonly string[], range: RangeId): DateTick[] {
  const ticks: DateTick[] = [];
  const n = dates.length;
  if (range === '1y' || n > 60) {
    dates.forEach((date, index) => {
      if (date.endsWith('-01') && index >= 8 && index <= n - 4) ticks.push({ index, date, label: monthShort(date) });
    });
  } else {
    for (let index = n - 1; index >= 0; index -= 7) {
      const date = dates[index]!;
      ticks.unshift({ index, date, label: formatShortDate(date) });
    }
  }
  return ticks;
}
