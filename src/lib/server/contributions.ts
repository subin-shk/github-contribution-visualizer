import { TtlCache } from '../contributions/cache.ts';
import { fetchGitHubContributions } from '../contributions/github.ts';
import type { ContributionSeries } from '../contributions/types.ts';

/**
 * Server-only access to contribution data. GITHUB_TOKEN is read here and never serialized into
 * responses, rendered images or client bundles (it has no NEXT_PUBLIC_ prefix).
 */

const cache = new TtlCache<ContributionSeries>(10 * 60_000);
const inflight = new Map<string, Promise<ContributionSeries>>();

export function githubConfigured(): boolean {
  return Boolean(process.env.GITHUB_TOKEN?.trim());
}

export async function getContributions(login: string): Promise<ContributionSeries> {
  const key = login.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const pending = inflight.get(key);
  if (pending) return pending;
  const request = fetchGitHubContributions(login, { token: process.env.GITHUB_TOKEN?.trim() })
    .then((series) => {
      cache.set(key, series);
      return series;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}
