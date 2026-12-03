import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site.ts';

// Built once into sitemap.xml, including for the static (GitHub Pages) export.
export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, lastModified: new Date(), changeFrequency: 'weekly', priority: 1 }];
}
