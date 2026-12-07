'use client';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { play } from '@/lib/sound';

const STEPS = ['3', '2', '1', 'GO!'];

/** 3-2-1 announcement for a match that has only just started. Purely cosmetic: never blocks input or state. */
export function MatchIntro({ matchKey, fresh, title }: { matchKey: string; fresh: boolean; title: string }) {
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    if (!fresh) return;
    const key = `closer.intro.${matchKey}`;
    try { if (sessionStorage.getItem(key)) return; } catch { /* noop */ }
    setStep(0);
    const timers = STEPS.map((_, i) => setTimeout(() => { setStep(i); play(i === STEPS.length - 1 ? 'go' : 'tick'); }, i * 550));
    timers.push(setTimeout(() => { setStep(null); try { sessionStorage.setItem(key, '1'); } catch { /* noop */ } }, STEPS.length * 550 + 250));
    return () => { timers.forEach(clearTimeout); setStep(null); };
  }, [matchKey, fresh]);

  if (step === null) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background/80" aria-live="assertive">
      <p className="eyebrow !text-sm !text-primary">Match start · {title}</p>
      <motion.p key={step} initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25 }}
        className={`heading text-8xl italic drop-shadow-[0_0_35px_rgb(79_140_255/0.8)] ${step === 3 ? 'text-gold' : ''}`}>{STEPS[step]}</motion.p>
    </div>
  );
}
