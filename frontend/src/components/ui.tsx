'use client';
import { useEffect, useState } from 'react';
import { animate, motion } from 'framer-motion';
import { Gamepad2, Loader2, Volume2, VolumeX } from 'lucide-react';
import { play, setSoundEnabled, soundEnabled } from '@/lib/sound';

/** One listener for button feedback so components stay unaware of audio. */
export function ClickSounds() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element).closest?.('button');
      if (b && !b.disabled) play('click');
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}

export function SoundToggle() {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(soundEnabled()), []);
  return (
    <button onClick={() => { setSoundEnabled(!on); setOn(!on); }} aria-pressed={on} aria-label={on ? 'Sound effects on' : 'Sound effects off'} title={on ? 'Mute sound effects' : 'Turn sound effects on'}
      className="rounded-lg border border-line bg-card p-2 text-muted transition hover:border-primary hover:text-foreground">
      {on ? <Volume2 size={16} /> : <VolumeX size={16} />}
    </button>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/40"><Gamepad2 size={18} className="text-white" /></span>
      <span className="heading text-lg tracking-[0.2em]">Closer</span>
    </span>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-muted" role="status">
      <Loader2 className="animate-spin text-primary" size={32} />
      <p className="eyebrow">{label}</p>
    </div>
  );
}

/** Counts up to `value`. The timeout guarantees the final number even where animation frames are paused. */
export function CountUp({ value, delay = 0 }: { value: number; delay?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const controls = animate(0, value, { duration: 0.8, delay, onUpdate: (v) => setShown(Math.round(v)) });
    // stop first: a paused animation must not resume later and overwrite the final number
    const t = setTimeout(() => { controls.stop(); setShown(value); }, (delay + 1) * 1000);
    return () => { controls.stop(); clearTimeout(t); };
  }, [value, delay]);
  return <>{shown}</>;
}

export function Progress({ value, tone = 'primary', label }: { value: number; tone?: 'primary' | 'secondary' | 'gold'; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const bar = tone === 'gold' ? 'bg-gold' : tone === 'secondary' ? 'bg-secondary' : 'bg-primary';
  return (
    <div className="h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className={`h-full rounded-full ${bar}`} initial={false} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
    </div>
  );
}
