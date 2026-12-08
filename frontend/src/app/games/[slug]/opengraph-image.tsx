import { OG_SIZE, shareImage } from '@/lib/og';
import { GAME_PAGES } from '@/lib/seo';

export const alt = 'A two-player game on Closer';
export const size = OG_SIZE;
export const contentType = 'image/png';
export const generateStaticParams = () => GAME_PAGES.map((g) => ({ slug: g.slug }));

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const heading = GAME_PAGES.find((g) => g.slug === slug)?.heading ?? 'Online games for two';
  return shareImage(heading.split(' – ')[0], 'Free · 2 players · in your browser');
}
