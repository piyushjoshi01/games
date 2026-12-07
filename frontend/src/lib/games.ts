import { ArrowDownUp, Layers, MessageCircleQuestion, type LucideIcon } from 'lucide-react';
import type { RoomGameType } from './types';

export const GAME_INFO: Record<RoomGameType, { title: string; desc: string; icon: LucideIcon; accent: string; rules: string[] }> = {
  WORD_LADDER: {
    title: 'Word Ladder', desc: 'Climb from word to word, together or racing', icon: ArrowDownUp, accent: 'from-rose-500 to-pink-500',
    rules: ['Change one letter at a time.', 'Every step must be a real word.', 'Reach the target word.'],
  },
  KNOW_ME: {
    title: 'How Well Do You Know Me?', desc: 'One answers, the other guesses', icon: MessageCircleQuestion, accent: 'from-violet-500 to-fuchsia-500',
    rules: ['Six questions, taking turns to be the subject.', 'Picks stay secret until you have both chosen.', 'Take your time – it can wait until your partner is back.'],
  },
  UNO: {
    title: 'Uno', desc: 'Match colours and numbers, empty your hand', icon: Layers, accent: 'from-amber-500 to-red-500',
    rules: ['Match the colour or the number. Seven cards each.', 'With two players, Skip, Reverse, +2 and +4 give you another turn.', 'Call UNO before your second-to-last card, or risk drawing two.'],
  },
};
