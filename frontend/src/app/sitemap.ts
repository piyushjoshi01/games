import type { MetadataRoute } from 'next';
import { GAME_PAGES, gamePath } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, priority: 1 }, ...GAME_PAGES.map((g) => ({ url: `${SITE_URL}${gamePath(g.slug)}`, priority: 0.8 }))];
}
