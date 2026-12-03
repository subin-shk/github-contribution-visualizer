import { addDays } from '../util/dates.ts';
import { ContributionError } from './errors.ts';
import { normalizeSeries } from './normalize.ts';
import type { ContributionSeries } from './types.ts';

/**
 * Browser-side previews without a server or token. GitHub's own APIs either need a token
 * (GraphQL) or block cross-origin requests (the profile calendar), so a static site (GitHub
 * Pages) reads the public contribution calendar through this open, CORS-enabled service. Only
 * the username is sent. The README image itself is still rendered by the GitHub Action, which
 * reads GitHub directly.
 */
export const PUBLIC_API_ORIGIN = 'https://github-contributions-api.jogruber.de';

interface PublicApiBody {
  contributions?: unknown;
}

/** Convert a `/v4/<user>?y=last` response into a 365-day series ending on its last day. */
export function seriesFromPublicApi(login: string, body: unknown, fetchedAt = new Date().toISOString()): ContributionSeries {
  const list = (body as PublicApiBody | null)?.contributions;
  if (!Array.isArray(list)) throw new ContributionError('UPSTREAM_ERROR');
  const days = list
    .filter((d): d is { date: string; count: number } => !!d && typeof d === 'object' && typeof (d as { date?: unknown }).date === 'string')
    .map((d) => ({ date: d.date, count: Number(d.count) }));
  // The service returns whole weeks up to today; keep the latest 365 days like the GraphQL path.
  const end = days.reduce((latest, d) => (/^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.date > latest ? d.date : latest), '');
  if (!end) throw new ContributionError('UPSTREAM_ERROR');
  return normalizeSeries({ login, name: null, source: 'github', start: addDays(end, -364), end, days, fetchedAt });
}

export async function fetchPublicSeries(login: string, signal?: AbortSignal): Promise<ContributionSeries> {
  let res: Response;
  try {
    res = await fetch(`${PUBLIC_API_ORIGIN}/v4/${encodeURIComponent(login)}?y=last`, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ContributionError('NETWORK_ERROR', { cause: err });
  }
  if (res.status === 404) throw new ContributionError('NOT_FOUND');
  if (res.status === 429) throw new ContributionError('RATE_LIMITED');
  if (!res.ok) throw new ContributionError('UPSTREAM_ERROR');
  const body: unknown = await res.json().catch(() => null);
  return seriesFromPublicApi(login, body);
}
