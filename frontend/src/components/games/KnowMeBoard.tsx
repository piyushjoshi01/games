'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Heart, Hourglass, RotateCcw, X } from 'lucide-react';
import type { KnowMeData, KnowMeMatch, PublicUser } from '@/lib/types';

type Result = Promise<{ ok: boolean; error?: { message: string } }>;

export function KnowMeBoard({ match, me, partner, partnerOnline, onChoose, onPlayAgain, onClose }: {
  match: KnowMeMatch; me: string; partner: PublicUser; partnerOnline: boolean;
  onChoose: (round: number, choice: number) => Result; onPlayAgain: (pack: KnowMeData['pack']) => Result; onClose: () => void;
}) {
  const data = match.data;
  const { round, revealed, roundIndex, totalRounds } = data;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nameOf = (id: string) => (id === me ? 'You' : partner.displayName);
  const done = match.status !== 'ACTIVE';
  const last = revealed[revealed.length - 1];

  async function run(p: () => Result) {
    setBusy(true); setError('');
    const r = await p();
    setBusy(false);
    if (!r.ok) setError(r.error?.message ?? 'Something went wrong');
  }

  const scoreLine = `You ${match.scores[me] ?? 0} · ${partner.displayName} ${match.scores[partner.id] ?? 0}`;

  const Reveal = ({ r }: { r: KnowMeData['revealed'][number] }) => {
    const guesser = r.subjectId === me ? partner.id : me;
    return (
      <div className={`rounded-2xl border p-3 text-left text-sm ${r.correct ? 'border-emerald-400' : 'border-line'} bg-card`}>
        <p className="text-xs text-muted">{r.subjectId === me ? r.selfPrompt : r.aboutPrompt.replace('{name}', partner.displayName)}</p>
        <p className="mt-1 font-semibold">{r.options[r.answer]}</p>
        <p className={`mt-0.5 flex items-center gap-1 ${r.correct ? 'text-emerald-600' : 'text-muted'}`}>
          {r.correct ? <Check size={14} /> : <X size={14} />}
          {r.correct ? `${nameOf(guesser)} got it!` : `${nameOf(guesser)} guessed “${r.options[r.guess]}”`}
        </p>
      </div>
    );
  };

  if (done) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl border border-line bg-card p-6 text-center shadow-sm">
          <Heart className="mx-auto mb-2 text-rose-500" fill="currentColor" size={32} />
          <h2 className="text-2xl font-bold">{match.status === 'ABANDONED' ? 'Quiz ended' : 'How well did you do?'}</h2>
          <p className="mt-1 text-lg">{scoreLine}</p>
          <p className="text-sm text-muted">One point for every correct guess.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button disabled={busy} onClick={() => run(() => onPlayAgain(data.pack))} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 font-semibold text-white hover:bg-rose-600 disabled:opacity-50"><RotateCcw size={16} /> Play again</button>
            <button onClick={onClose} className="rounded-xl border border-line px-5 py-2.5 font-semibold">Back to lobby</button>
          </div>
          {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
        </div>
        {revealed.map((r, i) => <Reveal key={i} r={r} />)}
      </div>
    );
  }
  if (!round) return null;

  const aboutMe = round.subjectId === me;
  const locked = round.myChoice !== null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>Question {roundIndex + 1} of {totalRounds}</span>
        <span>{scoreLine}</span>
      </div>

      {/* enter animation only: waiting on an exit animation would stall the next question in a background tab */}
        <motion.div key={roundIndex} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}
          className="rounded-3xl border border-line bg-card p-6 text-center shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-500">{aboutMe ? 'About you — answer honestly' : `About ${partner.displayName} — make your guess`}</p>
          <h2 className="mt-2 text-xl font-bold">{aboutMe ? round.selfPrompt : round.aboutPrompt.replace('{name}', partner.displayName)}</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {round.options.map((o, i) => (
              <button key={i} disabled={locked || busy} aria-pressed={round.myChoice === i} onClick={() => run(() => onChoose(roundIndex, i))}
                className={`rounded-2xl border-2 px-4 py-3 font-medium transition ${round.myChoice === i ? 'border-rose-500 bg-rose-500 text-white' : 'border-line enabled:hover:border-rose-300 disabled:opacity-50'}`}>{o}</button>
            ))}
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-muted" role="status">
            {locked ? <><Hourglass size={14} /> Locked in. Waiting for {partner.displayName}{partnerOnline ? '' : ' (offline)'}…</>
              : round.partnerHasChosen ? `${partner.displayName} has chosen. Your turn!` : 'Your choice stays secret until you have both picked.'}
          </p>
          {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
        </motion.div>

      {last && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Last reveal</p>
          <Reveal r={last} />
        </div>
      )}
    </div>
  );
}
