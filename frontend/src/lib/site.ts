/** The public address of the site. Change NEXT_PUBLIC_SITE_URL when a custom domain is connected. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://games-joshi01.vercel.app').replace(/\/$/, '');
export const SITE_NAME = 'Closer';
export const OG_BASE = { siteName: SITE_NAME, type: 'website', locale: 'en_US' } as const;
