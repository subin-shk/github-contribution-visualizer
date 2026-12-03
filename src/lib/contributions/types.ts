/** One calendar day of contribution activity. `date` is an ISO date (YYYY-MM-DD, UTC). */
export interface ContributionDay {
  date: string;
  count: number;
  /** True when the upstream response had no entry for this date and zero was filled in. */
  filled?: boolean;
}

export type DataSource = 'github' | 'demo';

export type RangeId = '30d' | '1y';

export const RANGE_DAYS: Record<RangeId, number> = { '30d': 30, '1y': 365 };

/**
 * The normalized contribution series every renderer consumes.
 * `days` is continuous and ascending: gaps in upstream data are filled with zero
 * and counted in `filledDays` so nothing is silently invented.
 */
export interface ContributionSeries {
  login: string;
  name: string | null;
  source: DataSource;
  days: ContributionDay[];
  total: number;
  max: number;
  start: string;
  end: string;
  /** Days missing from the upstream response that were filled with zero. */
  filledDays: number;
  fetchedAt: string;
}
