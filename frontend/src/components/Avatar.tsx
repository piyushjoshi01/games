import { Zap, Star, Moon, Flame, Gem, Cat, Dog, Coffee, Rocket, Cloud, type LucideIcon } from 'lucide-react';

// ids are stored on user accounts, so only the artwork changes (`heart`, `sun`, `flower` keep their ids)
export const AVATARS: Record<string, { icon: LucideIcon; bg: string; label: string }> = {
  heart: { icon: Zap, bg: 'from-blue-500 to-indigo-600', label: 'bolt' },
  star: { icon: Star, bg: 'from-amber-400 to-orange-600', label: 'star' },
  moon: { icon: Moon, bg: 'from-indigo-500 to-purple-700', label: 'moon' },
  sun: { icon: Flame, bg: 'from-orange-500 to-red-600', label: 'flame' },
  flower: { icon: Gem, bg: 'from-fuchsia-500 to-violet-700', label: 'gem' },
  cat: { icon: Cat, bg: 'from-violet-500 to-indigo-700', label: 'cat' },
  dog: { icon: Dog, bg: 'from-emerald-500 to-teal-700', label: 'dog' },
  coffee: { icon: Coffee, bg: 'from-stone-500 to-stone-700', label: 'coffee' },
  rocket: { icon: Rocket, bg: 'from-sky-400 to-blue-700', label: 'rocket' },
  cloud: { icon: Cloud, bg: 'from-cyan-500 to-sky-700', label: 'cloud' },
};

export function Avatar({ name, avatar, size = 40, online, ring }: { name: string; avatar: string; size?: number; online?: boolean; ring?: 'gold' | 'primary' | 'defeat' }) {
  const a = AVATARS[avatar] ?? AVATARS.heart;
  const Icon = a.icon;
  const glow = ring === 'gold' ? 'ring-4 ring-gold shadow-[0_0_30px_rgb(255_209_102/0.65)]'
    : ring === 'primary' ? 'ring-2 ring-primary shadow-[0_0_18px_rgb(79_140_255/0.7)]'
    : ring === 'defeat' ? 'ring-2 ring-defeat/70' : 'ring-1 ring-white/15';
  return (
    <span className="relative inline-flex shrink-0" title={name}>
      <span className={`inline-flex items-center justify-center rounded-[28%] bg-gradient-to-br text-white transition-shadow ${a.bg} ${glow}`} style={{ width: size, height: size }}>
        <Icon size={size * 0.52} strokeWidth={2.2} aria-hidden />
      </span>
      {online !== undefined && (
        <span className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-card ${online ? 'bg-win' : 'bg-stone-500'}`} role="img" aria-label={online ? 'online' : 'offline'} />
      )}
    </span>
  );
}
