import { Ban, Repeat } from 'lucide-react';
import type { UnoCardData, UnoColor } from '@/lib/types';

export const UNO_BG: Record<UnoColor | 'wild', string> = {
  red: 'bg-red-500', yellow: 'bg-amber-400', green: 'bg-emerald-600', blue: 'bg-blue-600',
  wild: 'bg-[conic-gradient(#ef4444_0_25%,#fbbf24_0_50%,#059669_0_75%,#2563eb_0)]',
};

const label = (v: UnoCardData['value']) => (v === 'draw2' ? '+2' : v === 'wild4' ? '+4' : v === 'wild' ? '★' : v);

export function cardName(c: UnoCardData) {
  const value = c.value === 'draw2' ? 'draw two' : c.value === 'wild4' ? 'wild draw four' : c.value;
  return c.color === 'wild' ? value : `${c.color} ${value}`;
}

export function UnoCard({ card, size = 'md' }: { card: UnoCardData; size?: 'md' | 'lg' }) {
  const icon = size === 'lg' ? 40 : 28;
  return (
    <span className={`flex items-center justify-center rounded-xl border-4 border-white shadow-lg shadow-black/40 ${UNO_BG[card.color]} ${size === 'lg' ? 'h-32 w-22' : 'h-22 w-15'}`}>
      <span className={`flex items-center justify-center rounded-full bg-white font-black text-stone-900 ${size === 'lg' ? 'h-16 w-16 text-3xl' : 'h-10 w-10 text-xl'}`}>
        {card.value === 'skip' ? <Ban size={icon} /> : card.value === 'reverse' ? <Repeat size={icon} /> : label(card.value)}
      </span>
    </span>
  );
}

export function CardBack({ small }: { small?: boolean }) {
  return <span className={`flex items-center justify-center rounded-lg border-2 border-white bg-gradient-to-br from-[#1d2740] to-black font-black italic text-gold shadow-lg ${small ? 'h-12 w-8 text-[9px]' : 'h-32 w-22 border-4 text-xl'}`}>UNO</span>;
}
