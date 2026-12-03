import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
];

/**
 * `STATIC_EXPORT=1` builds a plain static site (GitHub Pages): no server, so no API routes, no
 * custom headers, and the page runs in design-only mode. `BASE_PATH` is the subpath it is served
 * from, e.g. `/github-contribution-visualizer`.
 */
const staticExport = process.env.STATIC_EXPORT === '1';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_STATIC_EXPORT: staticExport ? '1' : '' },
  ...(staticExport
    ? {
        output: 'export',
        basePath: process.env.BASE_PATH || '',
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {
        async headers() {
          return [{ source: '/:path*', headers: securityHeaders }];
        },
      }),
};

export default nextConfig;
