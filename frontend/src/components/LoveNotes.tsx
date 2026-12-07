'use client';
import { useEffect, useRef, useState } from 'react';
import { Heart, Send } from 'lucide-react';
import type { Note } from '@/lib/types';

export function LoveNotes({ notes, me, partnerName, disabled, onSend }: { notes: Note[]; me: string; partnerName: string; disabled: boolean; onSend: (m: string) => Promise<{ ok: boolean; error?: { message: string } }> }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }); }, [notes.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const m = text.trim();
    if (!m) return;
    const r = await onSend(m);
    if (r.ok) { setText(''); setErr(''); } else setErr(r.error?.message ?? 'Could not send');
  }
  return (
    <section className="flex flex-col rounded-2xl border border-line bg-card p-4 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted"><Heart size={14} className="text-rose-500" fill="currentColor" /> Love notes</h2>
      <div className="mb-3 max-h-56 min-h-16 space-y-2 overflow-y-auto pr-1" aria-live="polite">
        {notes.length === 0 && <p className="text-sm text-muted">Send {partnerName || 'your partner'} a little note…</p>}
        {notes.map((n) => (
          <div key={n.id} className={`flex ${n.senderId === me ? 'justify-end' : 'justify-start'}`}>
            <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm ${n.senderId === me ? 'rounded-br-sm bg-rose-500 text-white' : 'rounded-bl-sm bg-rose-100 text-rose-950 dark:bg-rose-950 dark:text-rose-50'}`}>{n.message}</p>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input
          value={text} onChange={(e) => setText(e.target.value)} maxLength={280} disabled={disabled}
          placeholder={disabled ? 'Waiting for your partner…' : 'Write something sweet'}
          className="min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-rose-400 disabled:opacity-50"
          aria-label="Love note"
        />
        <button disabled={disabled || !text.trim()} className="rounded-xl bg-rose-500 px-3 text-white transition hover:bg-rose-600 disabled:opacity-40" aria-label="Send note"><Send size={16} /></button>
      </form>
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </section>
  );
}
