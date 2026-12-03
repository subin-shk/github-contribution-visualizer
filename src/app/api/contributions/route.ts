import { ContributionError } from '@/lib/contributions/errors.ts';
import { normalizeUsername } from '@/lib/contributions/username.ts';
import { getContributions } from '@/lib/server/contributions.ts';

export const dynamic = 'force-dynamic';

/** GET /api/contributions?user=<login> → the last year of daily contribution counts. */
export async function GET(request: Request): Promise<Response> {
  const user = normalizeUsername(new URL(request.url).searchParams.get('user'));
  try {
    if (!user) throw new ContributionError('INVALID_USERNAME');
    const series = await getContributions(user);
    return Response.json({ series }, { headers: { 'Cache-Control': 'private, max-age=300' } });
  } catch (err) {
    const error = err instanceof ContributionError ? err : new ContributionError('UPSTREAM_ERROR', { cause: err });
    if (!(err instanceof ContributionError)) console.error('contributions: unexpected failure', err);
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' };
    if (error.retryAfter) headers['Retry-After'] = String(error.retryAfter);
    return Response.json(error.toJSON(), { status: error.status, headers });
  }
}
