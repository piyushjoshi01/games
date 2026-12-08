import { OG_SIZE, shareImage } from '@/lib/og';

export const alt = 'Closer – online games for two';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return shareImage('Online games for two', 'Live matches for long-distance couples and friends');
}
