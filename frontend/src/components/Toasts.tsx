'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import type { Toast } from '@/lib/useRoom';

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className={`rounded-full px-4 py-2 text-sm font-medium shadow-lg ${t.tone === 'warn' ? 'bg-amber-100 text-amber-900' : t.tone === 'love' ? 'bg-rose-500 text-white' : 'bg-white text-stone-800'}`}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function HeartBurst({ burst }: { burst: number }) {
  if (!burst) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" key={burst} aria-hidden>
      {Array.from({ length: 10 }).map((_, i) => (
        <motion.span
          key={i}
          className="absolute bottom-0 text-rose-500"
          style={{ left: `${10 + ((i * 83) % 80)}%` }}
          initial={{ y: 0, opacity: 0.9, scale: 0.6 }}
          animate={{ y: -420 - (i % 4) * 60, opacity: 0, scale: 1.2 }}
          transition={{ duration: 2.2 + (i % 3) * 0.4, delay: i * 0.06, ease: 'easeOut' }}
        >
          <Heart fill="currentColor" size={22 + (i % 3) * 8} />
        </motion.span>
      ))}
    </div>
  );
}
