'use client';
import { AnimatePresence, motion } from 'framer-motion';
import type { Toast } from '@/lib/useRoom';

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[70] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className={`rounded-lg border bg-raised px-4 py-2 font-display text-sm font-semibold tracking-wide shadow-xl ${t.tone === 'warn' ? 'border-gold text-gold' : t.tone === 'good' ? 'border-win text-win' : 'border-primary'}`}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
