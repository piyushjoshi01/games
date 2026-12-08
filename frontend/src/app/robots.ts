import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// rooms stay crawlable on purpose: crawlers must be able to read their noindex tag
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE_URL}/sitemap.xml` };
}
