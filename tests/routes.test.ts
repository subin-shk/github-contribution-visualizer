import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Route handlers called directly, with GitHub mocked at the fetch boundary. */

const TOKEN = 'ghp_TEST_TOKEN_never_leak';

function graphQl(login: string) {
  return {
    data: {
      user: {
        login,
        name: 'Route Test',
        contributionsCollection: {
          contributionCalendar: { totalContributions: 5, weeks: [{ contributionDays: [{ date: new Date().toISOString().slice(0, 10), contributionCount: 5 }] }] },
        },
      },
    },
  };
}

beforeEach(() => {
  vi.resetModules(); // fresh in-memory cache per test
  vi.stubEnv('GITHUB_TOKEN', TOKEN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/contributions', () => {
  it('returns normalized data and never echoes the token', async () => {
    const fetchMock = vi.fn(async () => Response.json(graphQl('octocat')));
    vi.stubGlobal('fetch', fetchMock);
    const { GET } = await import('../src/app/api/contributions/route.ts');
    const res = await GET(new Request('http://localhost/api/contributions?user=octocat'));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(TOKEN);
    const body = JSON.parse(text);
    expect(body.series.login).toBe('octocat');
    expect(body.series.days).toHaveLength(365);
    expect(body.series.total).toBe(5);
  });

  it('caches repeated lookups', async () => {
    const fetchMock = vi.fn(async () => Response.json(graphQl('octocat')));
    vi.stubGlobal('fetch', fetchMock);
    const { GET } = await import('../src/app/api/contributions/route.ts');
    await GET(new Request('http://localhost/api/contributions?user=octocat'));
    await GET(new Request('http://localhost/api/contributions?user=OctoCat'));
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects invalid usernames with 400', async () => {
    const { GET } = await import('../src/app/api/contributions/route.ts');
    const res = await GET(new Request('http://localhost/api/contributions?user=%3Cscript%3E'));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('INVALID_USERNAME');
  });

  it('reports unknown users with 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { user: null }, errors: [{ type: 'NOT_FOUND' }] })));
    const { GET } = await import('../src/app/api/contributions/route.ts');
    const res = await GET(new Request('http://localhost/api/contributions?user=nobody-here'));
    expect(res.status).toBe(404);
  });

  it('reports rate limits with 429 and Retry-After', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429, headers: { 'retry-after': '42' } })));
    const { GET } = await import('../src/app/api/contributions/route.ts');
    const res = await GET(new Request('http://localhost/api/contributions?user=octocat'));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('42');
  });

  it('reports a missing server token as 503 NOT_CONFIGURED', async () => {
    vi.stubEnv('GITHUB_TOKEN', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { GET } = await import('../src/app/api/contributions/route.ts');
    const res = await GET(new Request('http://localhost/api/contributions?user=octocat'));
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe('NOT_CONFIGURED');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('GET /api/world', () => {
  it('renders an SVG with strict headers for a real user', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(graphQl('octocat'))));
    const { GET } = await import('../src/app/api/world/route.ts');
    const res = await GET(new Request('http://localhost/api/world?user=octocat&style=city&theme=night'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml; charset=utf-8');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('cache-control')).toMatch(/max-age=3600/);
    const svg = await res.text();
    expect(svg).toContain('<svg');
    expect(svg).toContain('@octocat');
    expect(svg).not.toContain('DEMO DATA');
    expect(svg).not.toContain(TOKEN);
  });

  it('caps caching at the next automatic day/night switch', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(graphQl('octocat'))));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-01T11:45:00Z')); // 17:30 in Kathmandu, night at 18:00
    try {
      const { GET } = await import('../src/app/api/world/route.ts');
      const res = await GET(new Request('http://localhost/api/world?user=octocat&theme=auto&tz=Asia%2FKathmandu&day=6&night=18'));
      const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1]);
      expect(maxAge).toBeGreaterThan(1700);
      expect(maxAge).toBeLessThanOrEqual(1800);
    } finally {
      vi.useRealTimers();
    }
  });

  it('serves labeled demo images without a token', async () => {
    vi.stubEnv('GITHUB_TOKEN', '');
    const { GET } = await import('../src/app/api/world/route.ts');
    const res = await GET(new Request('http://localhost/api/world?demo=1&style=mountains'));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('DEMO DATA');
  });

  it('renders a readable error card instead of a broken image', async () => {
    vi.stubEnv('GITHUB_TOKEN', '');
    const { GET } = await import('../src/app/api/world/route.ts');
    const res = await GET(new Request('http://localhost/api/world?user=octocat'));
    expect(res.headers.get('x-contribution-world-error')).toBe('NOT_CONFIGURED');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(await res.text()).toContain('could not render');
  });
});
