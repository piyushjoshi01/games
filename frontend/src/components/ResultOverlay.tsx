'use client';
import { motion } from 'framer-motion';
import { Heart, RotateCcw, Trophy, X, PartyPopper } from 'lucide-react';
import type { GameView, PublicUser } from '@/lib/types';
import { WordRow } from './WordRow';

export function ResultOverlay({ game, me, players, rematchVotes, onRematch, onClose }: {
  game: GameView; me: string; players: PublicUser[]; rematchVotes: string[]; onRematch: () => void; onClose: () => void;
}) {
  const name = (id: string | null) => players.find((p) => p.id === id)?.displayName ?? 'Someone';
  const competitive = game.mode === 'COMPETITIVE';
  const abandoned = game.status === 'ABANDONED';
  const iWon = game.winnerId === me;
  const ladder = competitive ? game.ladders.find((l) => l.ownerId === (game.winnerId ?? me)) : game.ladders[0];
  const moves = (ladder?.words?.length ?? 1) - 1;
  const voted = rematchVotes.includes(me);
  const title = abandoned ? 'Game ended' : competitive ? (iWon ? 'You win!' : `${name(game.winnerId)} wins!`) : 'You did it together!';
  const sub = abandoned ? 'The game was abandoned before anyone reached the goal.'
    : competitive ? `${name(game.winnerId)} reached ${game.targetWord.toUpperCase()} in ${moves} moves (best possible: ${game.optimalMoves}).`
    : `${name(game.solvedBy)} made the final move — ${moves} moves (best possible: ${game.optimalMoves}).`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Game result">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        className="relative w-full max-w-md rounded-3xl bg-card p-6 text-center shadow-2xl">
        <button onClick={onClose} className="absolute right-3 top-3 rounded-full p-1.5 text-muted hover:bg-black/5" aria-label="Close"><X size={18} /></button>
        <motion.div animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: 2, duration: 0.6 }} className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-500">
          {abandoned ? <Heart size={30} /> : competitive && !iWon ? <Trophy size={30} /> : <PartyPopper size={30} />}
        </motion.div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mt-1 text-sm text-muted">{sub}</p>
        {!abandoned && ladder?.words && (
          <div className="mt-4 max-h-48 space-y-1.5 overflow-y-auto">
            {ladder.words.map((w, i) => <WordRow key={i} word={w} size="sm" prev={i ? ladder.words![i - 1] : undefined} variant={i === 0 ? 'start' : i === ladder.words!.length - 1 ? 'target' : 'move'} animate={false} />)}
          </div>
        )}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button onClick={onRematch} disabled={voted} className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 font-semibold text-white transition hover:bg-rose-600 disabled:opacity-60">
            <RotateCcw size={16} /> {voted ? 'Waiting for your partner…' : rematchVotes.length ? 'Accept rematch' : 'Rematch'}
          </button>
          <button onClick={onClose} className="rounded-xl border border-line px-5 py-2.5 font-semibold transition hover:bg-black/5">Back to lobby</button>
        </div>
        {rematchVotes.length > 0 && !voted && <p className="mt-3 text-sm text-rose-500">Your partner wants a rematch!</p>}
      </motion.div>
    </div>
  );
}
