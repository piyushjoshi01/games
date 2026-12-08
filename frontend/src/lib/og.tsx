import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 };

/** The picture shown when a link is shared in chat apps and social media. */
export function shareImage(title: string, subtitle: string) {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, background: 'linear-gradient(135deg, #0b1020 40%, #2a1d5c)', color: '#f2f5ff' }}>
        <div style={{ display: 'flex', fontSize: 36, letterSpacing: 12, color: '#4f8cff' }}>CLOSER</div>
        <div style={{ display: 'flex', fontSize: 78, fontWeight: 700, lineHeight: 1.15, marginTop: 24 }}>{title}</div>
        <div style={{ display: 'flex', fontSize: 34, color: '#93a0c0', marginTop: 28 }}>{subtitle}</div>
        <div style={{ display: 'flex', width: 220, height: 10, marginTop: 40, background: '#ffd166' }} />
      </div>
    ),
    OG_SIZE,
  );
}
