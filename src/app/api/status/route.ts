import { githubConfigured } from '@/lib/server/contributions.ts';

export const dynamic = 'force-dynamic';

/** Lets the UI explain up front whether live data is available on this deployment. */
export function GET(): Response {
  return Response.json({ githubConfigured: githubConfigured() }, { headers: { 'Cache-Control': 'no-store' } });
}
