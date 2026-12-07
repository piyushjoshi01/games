'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, MessageSquare, Send } from 'lucide-react';
import type { Note } from '@/lib/types';

const QUICK = ['GG!', 'Nice move', 'Your turn 👀', 'Rematch?', 'Miss you ❤️'];
type Result = Promise<{ ok: boolean; error?: { message: string } }>;

/** Optional private messages (the old "love notes"), collapsed so the match stays in focus. */
export function Chat({ notes, me, partnerName, disabled, onSend }: { notes: Note[]; me: string; partnerName: string; disabled: boolean; onSend: (m: string) => Result }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const fromThem = notes.filter((n) => n.senderId !== me).length;
  const [seen, setSeen] = useState(fromThem);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) { setSeen(fromThem); endRef.current?.scrollIntoView({ block: 'nearest' }); } }, [open, fromThem, notes.length]);
  const unread = open ? 0 : Math.max(0, fromThem - seen);
  const latest = notes[notes.length - 1];

  async function send(message: string) {
    const r = await onSend(message);
    if (r.ok) { setText(''); setErr(''); } else setErr(r.error?.message ?? 'Could not send');
  }
  return (
    <section className="panel p-4">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2">
        <MessageSquare size={14} className="text-primary" />
        <span className="eyebrow">Messages</span>
        {unread > 0 && <span className="chip bg-primary text-white">{unread} new</span>}
        <ChevronDown size={16} className={`ml-auto text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {!open && unread > 0 && latest && <p className="mt-2 truncate text-sm text-muted">{partnerName}: {latest.message}</p>}
      {open && (
        <div className="mt-3">
          <div className="mb-2 max-h-48 min-h-12 space-y-1.5 overflow-y-auto pr-1" aria-live="polite">
            {notes.length === 0 && <p className="text-sm text-muted">Say something to {partnerName || 'your opponent'}.</p>}
            {notes.map((n) => (
              <div key={n.id} className={`flex ${n.senderId === me ? 'justify-end' : 'justify-start'}`}>
                <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-1.5 text-sm ${n.senderId === me ? 'bg-primary text-white' : 'bg-raised'}`}>{n.message}</p>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {QUICK.map((q) => <button key={q} disabled={disabled} onClick={() => void send(q)} className="rounded-md border border-line px-2 py-1 text-xs hover:border-primary disabled:opacity-40">{q}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void send(text.trim()); }} className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={280} disabled={disabled} aria-label="Message" placeholder={disabled ? 'Waiting for an opponent…' : 'Type a message'} className="field min-w-0 !py-2 text-sm" />
            <button disabled={disabled || !text.trim()} className="btn btn-primary !px-3" aria-label="Send message"><Send size={16} /></button>
          </form>
          {err && <p className="mt-1 text-xs text-defeat">{err}</p>}
        </div>
      )}
    </section>
  );
}
