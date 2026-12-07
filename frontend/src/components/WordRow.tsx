'use client';
import { motion } from 'framer-motion';

type Variant = 'start' | 'move' | 'target' | 'goal';

const STYLE: Record<Variant, string> = {
  start: 'bg-raised text-foreground border border-line',
  move: 'bg-gradient-to-b from-[#26365c] to-[#1c2844] text-white border border-primary/50',
  target: 'bg-gradient-to-b from-gold to-amber-500 text-background shadow-[0_0_18px_rgb(255_209_102/0.55)]',
  goal: 'border-2 border-dashed border-gold/70 text-gold',
};

/** One word as a row of letter tiles. The changed letter flips in; letters already matching `target` are marked. */
export function WordRow({ word, prev, target, variant = 'move', size = 'md', animate = true }: { word: string; prev?: string; target?: string; variant?: Variant; size?: 'sm' | 'md' | 'lg'; animate?: boolean }) {
  const dims = size === 'lg' ? 'h-12 w-12 text-2xl sm:h-14 sm:w-14 sm:text-3xl' : size === 'sm' ? 'h-8 w-8 text-base' : 'h-10 w-10 text-xl sm:h-12 sm:w-12 sm:text-2xl';
  return (
    <motion.div className="flex justify-center gap-1.5" initial={animate ? { opacity: 0, y: -16, scale: 0.9 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }} aria-label={word}>
      {word.split('').map((ch, i) => {
        const changed = prev !== undefined && prev[i] !== ch;
        const onTarget = variant === 'move' && target?.[i] === ch;
        return (
          <motion.span key={i} initial={animate && changed ? { rotateX: 180, scale: 1.4 } : false} animate={{ rotateX: 0, scale: 1 }} transition={{ delay: 0.08, duration: 0.35 }}
            className={`relative flex items-center justify-center rounded-lg font-mono font-bold uppercase ${dims} ${STYLE[variant]} ${changed ? 'ring-2 ring-primary' : ''} ${onTarget ? '!border-win !text-win' : ''}`}>
            {ch}
          </motion.span>
        );
      })}
    </motion.div>
  );
}
