import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site.ts';
import './globals.css';

const OG_IMAGE = { url: `${SITE_URL}/og.png`, width: 1280, height: 640, alt: 'GitHub contributions drawn as an animated mountain range, an isometric city and a line chart' };

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  title: { default: `${SITE_TITLE} · ${SITE_NAME}`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'GitHub contribution graph',
    'GitHub profile README',
    'contribution graph generator',
    'GitHub stats',
    'GitHub Action',
    'animated SVG',
    'README stats',
    'GitHub contributions',
    'profile README generator',
  ],
  authors: [{ name: 'subin-shk', url: 'https://github.com/subin-shk' }],
  category: 'developer tools',
  alternates: { canonical: `${SITE_URL}/` },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    url: `${SITE_URL}/`,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE],
    locale: 'en_US',
  },
  twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION, images: [OG_IMAGE] },
};

export const viewport: Viewport = {
  themeColor: '#070b18',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
