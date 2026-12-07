'use client';
import { motion } from 'framer-motion';

type Variant = 'start' | 'move' | 'target' | 'goal' | 'hidden' | 'mine';

const STYLE: Record<Variant, string> = {
  start: 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-100',
  move: 'bg-white text-rose-900 ring-1 ring-rose-200 dark:bg-[#3a2231] dark:text-rose-50 dark:ring-rose-900',
  mine: 'bg-rose-500 text-white',
  target: 'bg-emerald-500 text-white',
  goal: 'border-2 border-dashed border-emerald-400 text-emerald-600 dark:text-emerald-300 bg-transparent',
  hidden: 'bg-stone-200/60 text-transparent dark:bg-stone-700/60',
};

/** One word as a row of letter tiles. The letter that changed vs `prev` is highlighted. */
export function WordRow({ word, prev, variant = 'move', size = 'md', animate = true }: { word: string; prev?: string; variant?: Variant; size?: 'sm' | 'md' | 'lg'; animate?: boolean }) {
  const dims = size === 'lg' ? 'h-14 w-14 text-3xl sm:h-16 sm:w-16' : size === 'sm' ? 'h-8 w-8 text-base' : 'h-11 w-11 text-2xl sm:h-12 sm:w-12';
  return (
    <motion.div
      className="flex justify-center gap-1.5"
      initial={animate ? { opacity: 0, y: -14, scale: 0.92 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      aria-label={word}
    >
      {word.split('').map((ch, i) => {
        const changed = prev !== undefined && prev[i] !== ch;
        return (
          <span
            key={i}
            className={`flex items-center justify-center rounded-lg font-mono font-bold uppercase shadow-sm ${dims} ${STYLE[variant]} ${changed ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-transparent' : ''}`}
          >
            {ch}
          </span>
        );
      })}
    </motion.div>
  );
}
