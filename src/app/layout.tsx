import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'GitHub Contribution Visualizer: your GitHub activity, reimagined',
  description:
    'Turn your real GitHub contribution graph into an animated mountain range, an isometric city or a line graph, then drop it into your profile README as an SVG.',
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
