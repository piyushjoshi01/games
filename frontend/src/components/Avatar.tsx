import { Heart, Star, Moon, Sun, Flower2, Cat, Dog, Coffee, Rocket, Cloud, type LucideIcon } from 'lucide-react';

export const AVATARS: Record<string, { icon: LucideIcon; bg: string }> = {
  heart: { icon: Heart, bg: 'bg-rose-500' },
  star: { icon: Star, bg: 'bg-amber-500' },
  moon: { icon: Moon, bg: 'bg-indigo-500' },
  sun: { icon: Sun, bg: 'bg-orange-500' },
  flower: { icon: Flower2, bg: 'bg-pink-500' },
  cat: { icon: Cat, bg: 'bg-violet-500' },
  dog: { icon: Dog, bg: 'bg-emerald-600' },
  coffee: { icon: Coffee, bg: 'bg-stone-600' },
  rocket: { icon: Rocket, bg: 'bg-sky-500' },
  cloud: { icon: Cloud, bg: 'bg-cyan-600' },
};

export function Avatar({ name, avatar, size = 40, online }: { name: string; avatar: string; size?: number; online?: boolean }) {
  const a = AVATARS[avatar] ?? AVATARS.heart;
  const Icon = a.icon;
  return (
    <span className="relative inline-flex shrink-0" title={name}>
      <span className={`inline-flex items-center justify-center rounded-full text-white shadow-sm ${a.bg}`} style={{ width: size, height: size }}>
        <Icon size={size * 0.5} strokeWidth={2.2} aria-hidden />
      </span>
      {online !== undefined && (
        <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white dark:ring-[#2a1824] ${online ? 'bg-emerald-500' : 'bg-stone-400'}`} aria-label={online ? 'online' : 'offline'} />
      )}
    </span>
  );
}
