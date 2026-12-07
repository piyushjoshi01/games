import { ArrowDownUp, Layers, MessageCircleQuestion, type LucideIcon } from 'lucide-react';
import type { RoomGameType } from './types';

export const GAME_INFO: Record<RoomGameType, { title: string; desc: string; icon: LucideIcon; accent: string; modes: string; difficulty: string; art: string[]; rules: string[] }> = {
  WORD_LADDER: {
    title: 'Word Ladder', desc: 'Transform one word into another, a letter at a time. Race or climb as a team.', icon: ArrowDownUp, accent: 'from-blue-500 to-cyan-500',
    modes: 'Race or co-op', difficulty: 'Easy – Hard', art: ['C', 'O', 'L', 'D'],
    rules: ['Change one letter at a time.', 'Every step must be a real word.', 'Reach the target word.'],
  },
  UNO: {
    title: 'Uno', desc: 'Match colours and numbers, stack the pressure and empty your hand first.', icon: Layers, accent: 'from-amber-500 to-red-600',
    modes: '1 v 1', difficulty: 'Casual', art: ['7', '+2', '★', '+4'],
    rules: ['Match the colour or the number. Seven cards each.', 'With two players, Skip, Reverse, +2 and +4 give you another turn.', 'Call UNO before your second-to-last card, or risk drawing two.'],
  },
  KNOW_ME: {
    title: 'How Well Do You Know Me?', desc: 'A mind-reading duel: one answers in secret, the other has to call it.', icon: MessageCircleQuestion, accent: 'from-violet-500 to-fuchsia-600',
    modes: '1 v 1 quiz', difficulty: 'Casual', art: ['A', 'B', 'C', 'D'],
    rules: ['Six questions, taking turns to be the subject.', 'Picks stay secret until you have both chosen.', 'One point per correct guess. Most points wins.'],
  },
};
