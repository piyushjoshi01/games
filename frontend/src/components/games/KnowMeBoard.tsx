'use client';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Hourglass, X } from 'lucide-react';
import type { KnowMeData, KnowMeMatch, PublicUser } from '@/lib/types';

type Result = Promise<{ ok: boolean; error?: { message: string } }>;

export function Reveal({ r, me, partnerName }: { r: KnowMeData['revealed'][number]; me: string; partnerName: string }) {
  const guesser = r.subjectId === me ? partnerName : 'You';
  return (
    <motion.div initial={{ rotateX: 80, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} className={`panel p-3 text-left text-sm ${r.correct ? '!border-win' : '!border-defeat/60'}`}>
      <p className="text-xs text-muted">{r.subjectId === me ? r.selfPrompt : r.aboutPrompt.replace('{name}', partnerName)}</p>
      <p className="mt-1 font-semibold">{r.options[r.answer]}</p>
      <p className={`mt-0.5 flex items-center gap-1 ${r.correct ? 'text-win' : 'text-defeat'}`}>
        {r.correct ? <Check size={14} /> : <X size={14} />}
        {r.correct ? `${guesser} got it! +1` : `${guesser} guessed “${r.options[r.guess]}”`}
      </p>
    </motion.div>
  );
}

export function KnowMeBoard({ match, me, partner, partnerOnline, onChoose }: {
  match: KnowMeMatch; me: string; partner: PublicUser; partnerOnline: boolean;
  onChoose: (round: number, choice: number) => Result;
}) {
  const data = match.data;
  const { round, revealed, roundIndex, totalRounds } = data;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const last = revealed[revealed.length - 1];

  async function run(p: () => Result) {
    setBusy(true); setError('');
    const r = await p();
    setBusy(false);
    if (!r.ok) setError(r.error?.message ?? 'Something went wrong');
  }

  // finished: the result screen sits on top; keep the last answers visible underneath
  if (match.status !== 'ACTIVE' || !round) {
    return <div className="space-y-3">{revealed.map((r, i) => <Reveal key={i} r={r} me={me} partnerName={partner.displayName} />)}</div>;
  }

  const aboutMe = round.subjectId === me;
  const locked = round.myChoice !== null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5" aria-label={`Question ${roundIndex + 1} of ${totalRounds}`}>
        {Array.from({ length: totalRounds }).map((_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < revealed.length ? (revealed[i].correct ? 'bg-win' : 'bg-defeat') : i === roundIndex ? 'animate-pulse bg-primary' : 'bg-raised'}`} />
        ))}
      </div>
      <p className="eyebrow text-center">Round {roundIndex + 1} / {totalRounds}</p>

      {/* enter animation only: waiting on an exit animation would stall the next question in a background tab */}
        <motion.div key={roundIndex} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}
          className="panel p-5 text-center">
          <p className={`chip ${aboutMe ? 'bg-secondary text-white' : 'bg-primary text-white'}`}>{aboutMe ? 'About you — answer honestly' : `About ${partner.displayName} — make your guess`}</p>
          <h2 className="heading mt-3 text-xl normal-case">{aboutMe ? round.selfPrompt : round.aboutPrompt.replace('{name}', partner.displayName)}</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {round.options.map((o, i) => (
              <button key={i} disabled={locked || busy} aria-pressed={round.myChoice === i} onClick={() => run(() => onChoose(roundIndex, i))}
                className={`flex items-center gap-3 rounded-xl border-2 px-3 py-3 text-left font-medium transition active:scale-95 ${round.myChoice === i ? 'border-primary bg-primary/25 shadow-[0_0_18px_rgb(79_140_255/0.55)]' : 'border-line bg-background/60 enabled:hover:-translate-y-0.5 enabled:hover:border-primary disabled:opacity-45'}`}><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-raised font-display font-bold">{'ABCD'[i]}</span>{o}</button>
            ))}
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-muted" role="status">
            {locked ? <><Hourglass size={14} /> Locked in. Waiting for {partner.displayName}{partnerOnline ? '' : ' (offline)'}…</>
              : round.partnerHasChosen ? `${partner.displayName} has chosen. Your turn!` : 'Your choice stays secret until you have both picked.'}
          </p>
          {error && <p className="mt-2 text-sm text-defeat" role="alert">{error}</p>}
        </motion.div>

      {last && (
        <div>
          <p className="eyebrow mb-1">Last reveal</p>
          <Reveal key={revealed.length} r={last} me={me} partnerName={partner.displayName} />
        </div>
      )}
    </div>
  );
}
