import { ArrowDownUp, MessageCircleQuestion, type LucideIcon } from 'lucide-react';
import type { RoomGameType } from './types';

export const GAME_INFO: Record<RoomGameType, { title: string; desc: string; icon: LucideIcon }> = {
  WORD_LADDER: { title: 'Word Ladder', desc: 'Climb from word to word, together or racing', icon: ArrowDownUp },
  KNOW_ME: { title: 'How Well Do You Know Me?', desc: 'One answers, the other guesses', icon: MessageCircleQuestion },
};
