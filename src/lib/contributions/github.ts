import { ContributionError } from './errors.ts';
import { normalizeSeries, yearWindow } from './normalize.ts';
import type { ContributionSeries } from './types.ts';
import { normalizeUsername } from './username.ts';

/**
 * Data source: GitHub GraphQL API, `User.contributionsCollection.contributionCalendar`
 * (https://docs.github.com/en/graphql/reference/objects#contributioncalendar), the documented
 * source of the profile contribution graph. It requires a token, which stays on the server.
 */
export const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';

const QUERY = `query ContributionWorld($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login
    name
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

interface GraphQLResponse {
  data?: {
    user: null | {
      login: string;
      name: string | null;
      contributionsCollection?: {
        contributionCalendar?: {
          totalContributions: number;
          weeks?: Array<{ contributionDays?: Array<{ date: string; contributionCount: number }> }>;
        };
      };
    };
  };
  errors?: Array<{ type?: string; message?: string }>;
}

export interface FetchOptions {
  token: string | undefined;
  now?: Date;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export async function fetchGitHubContributions(rawLogin: string, options: FetchOptions): Promise<ContributionSeries> {
  const login = normalizeUsername(rawLogin);
  if (!login) throw new ContributionError('INVALID_USERNAME');
  if (!options.token) throw new ContributionError('NOT_CONFIGURED');

  const now = options.now ?? new Date();
  const { start, end } = yearWindow(now);
  const doFetch = options.fetchImpl ?? fetch;

  let response: Response;
  try {
    response = await doFetch(GITHUB_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'github-contribution-visualizer',
      },
      body: JSON.stringify({
        query: QUERY,
        variables: { login, from: `${start}T00:00:00Z`, to: now.toISOString() },
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
      cache: 'no-store',
    });
  } catch (cause) {
    throw new ContributionError('NETWORK_ERROR', { cause });
  }

  if (response.status === 401) throw new ContributionError('AUTH_FAILED');
  if (response.status === 403 || response.status === 429) {
    const retryAfter = retryAfterSeconds(response, now);
    const exhausted = response.headers.get('x-ratelimit-remaining') === '0';
    if (response.status === 429 || exhausted || retryAfter !== undefined) {
      throw new ContributionError('RATE_LIMITED', { retryAfter });
    }
    throw new ContributionError('AUTH_FAILED');
  }
  if (!response.ok) throw new ContributionError('UPSTREAM_ERROR');

  let body: GraphQLResponse;
  try {
    body = (await response.json()) as GraphQLResponse;
  } catch (cause) {
    throw new ContributionError('UPSTREAM_ERROR', { cause });
  }

  const errorTypes = (body.errors ?? []).map((e) => e.type);
  if (errorTypes.includes('NOT_FOUND')) throw new ContributionError('NOT_FOUND');
  if (errorTypes.includes('RATE_LIMITED')) throw new ContributionError('RATE_LIMITED');
  const user = body.data?.user;
  if (user === null) throw new ContributionError('NOT_FOUND');
  const weeks = user?.contributionsCollection?.contributionCalendar?.weeks;
  if (!user || !Array.isArray(weeks)) throw new ContributionError('UPSTREAM_ERROR');

  const days = weeks.flatMap((w) =>
    (w.contributionDays ?? []).map((d) => ({ date: d.date, count: d.contributionCount })),
  );
  return normalizeSeries({
    login: user.login,
    name: user.name,
    source: 'github',
    start,
    end,
    days,
    fetchedAt: now.toISOString(),
  });
}

function retryAfterSeconds(response: Response, now: Date): number | undefined {
  const retryAfter = Number(response.headers.get('retry-after'));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.ceil(retryAfter);
  const reset = Number(response.headers.get('x-ratelimit-reset'));
  if (Number.isFinite(reset) && reset > 0 && response.headers.get('x-ratelimit-remaining') === '0') {
    return Math.max(1, Math.ceil(reset - now.getTime() / 1000));
  }
  return undefined;
}
