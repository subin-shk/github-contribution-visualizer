import { configFromParams } from '@/lib/config/schema.ts';
import { createDemoSeries } from '@/lib/contributions/demo.ts';
import { ContributionError } from '@/lib/contributions/errors.ts';
import { normalizeUsername } from '@/lib/contributions/username.ts';
import { renderMessage, renderWorld } from '@/lib/render/index.ts';
import { getContributions } from '@/lib/server/contributions.ts';
import { nextTransition } from '@/lib/theme/mode.ts';

export const dynamic = 'force-dynamic';

const BASE_HEADERS = {
  'Content-Type': 'image/svg+xml; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  // An SVG opened directly must not be able to run anything or load anything.
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
};

/** Longest a rendered image may be cached by browsers, CDNs and GitHub's camo proxy. */
const MAX_AGE = 3600;

/**
 * GET /api/world?user=<login>&style=…  → SVG image for README embedding.
 * GET /api/world?demo=1&style=…        → the same pipeline on labeled demo data.
 *
 * Automatic themes are resolved on the server at request time in the configured time zone, and the
 * cache lifetime is capped at the next day/night flip so caches don't serve the wrong mode longer
 * than necessary. Failures render a readable message card (HTTP 200 so GitHub shows it instead of a
 * broken-image icon); the real error code is in the X-Contribution-World-Error header.
 */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const config = configFromParams(params);
  const now = new Date();
  const demo = params.get('demo') === '1';

  try {
    let series;
    if (demo) {
      series = createDemoSeries(now);
    } else {
      const user = normalizeUsername(params.get('user'));
      if (!user) throw new ContributionError('INVALID_USERNAME');
      series = await getContributions(user);
    }
    const { svg } = renderWorld({ series, config, now });
    const flip = nextTransition(config, now);
    const untilFlip = flip ? Math.floor((flip.getTime() - now.getTime()) / 1000) : MAX_AGE;
    const maxAge = Math.max(60, Math.min(MAX_AGE, untilFlip));
    return new Response(svg, {
      headers: {
        ...BASE_HEADERS,
        'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=60`,
      },
    });
  } catch (err) {
    const error = err instanceof ContributionError ? err : new ContributionError('UPSTREAM_ERROR', { cause: err });
    if (!(err instanceof ContributionError)) console.error('world: unexpected failure', err);
    return new Response(renderMessage('GitHub Contribution Visualizer could not render this image', error.message), {
      headers: {
        ...BASE_HEADERS,
        'Cache-Control': 'public, max-age=300',
        'X-Contribution-World-Error': error.code,
      },
    });
  }
}
