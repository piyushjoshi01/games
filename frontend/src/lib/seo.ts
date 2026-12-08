import type { RoomGameType } from './types';

/** Search-facing copy for each game page. Describe only what the game really does. */
export interface GamePage {
  slug: string;
  type: RoomGameType;
  title: string;
  heading: string;
  description: string;
  intro: string;
  steps: string[];
  highlights: string[];
  faq: { q: string; a: string }[];
  note?: string;
}

const COMMON_FAQ = [
  { q: 'Do I need an account or a download?', a: 'No. Pick a nickname and play in your web browser, on a phone or a computer.' },
  { q: 'Can we play from different countries?', a: 'Yes. Create a private room, send the code or invite link, and play live over the internet.' },
];

export const GAME_PAGES: GamePage[] = [
  {
    slug: 'word-ladder',
    type: 'WORD_LADDER',
    title: 'Two-Player Word Ladder Online – Race or Co-op',
    heading: 'Two-player word ladder online',
    description: 'Play word ladder online with a friend or partner. Change one letter at a time, race to the target word or solve it together. Free, in your browser.',
    intro: 'A word ladder turns one word into another by changing a single letter at each step, for example COLD → CORD → CARD → WARD → WARM. Here you play it live against a friend, or side by side as a team.',
    steps: ['Create a private room and send the invite link.', 'Choose head to head or co-op, a word length from 3 to 6 letters, and a difficulty.', 'Change exactly one letter per move. Every step must be a real word.', 'Reach the target word first, or together.'],
    highlights: ['Head-to-head races with live progress for both players', 'Co-op mode with alternating turns', 'Create your own start and target words as a challenge', 'Move count, timer, personal bests and match history'],
    faq: [{ q: 'Can my opponent see my words?', a: 'Not during a race. Both ladders are revealed when the match ends.' }, ...COMMON_FAQ],
  },
  {
    slug: 'uno',
    type: 'UNO',
    title: 'Play Uno Online With One Friend – 2 Player',
    heading: 'Two-player Uno online',
    description: 'A two-player Uno-style card game in your browser. Open a private room, invite one friend and race to empty your hand.',
    intro: 'A live card duel for exactly two players. Match the colour or the number, hit back with action cards and be the first to empty your hand.',
    steps: ['Create a private room and send the invite link.', 'Each player gets seven cards.', 'Match the colour or number of the top card, or draw.', 'Call UNO before your second-to-last card. The first empty hand wins.'],
    highlights: ['Skip, Reverse, +2 and +4 give you another turn with two players', 'Your hand is visible only to you', 'Catch your opponent if they forget to call UNO', 'Scores, win streaks and match history'],
    faq: [{ q: 'Can more than two people join?', a: 'No. Each room is a one-on-one match.' }, ...COMMON_FAQ],
    note: 'Uno is a trademark of Mattel. Closer is not affiliated with or endorsed by Mattel.',
  },
  {
    slug: 'how-well-do-you-know-me',
    type: 'KNOW_ME',
    title: 'How Well Do You Know Me? Online Quiz for Couples & Friends',
    heading: 'How well do you know me? – online quiz for two',
    description: 'A live quiz game for long-distance couples and friends. One answers in secret, the other guesses. Six questions, couple or friends pack.',
    intro: 'Find out who really pays attention. For each question one of you answers about yourself while the other guesses, and the picks stay hidden until you have both chosen.',
    steps: ['Create a private room and send the invite link.', 'Choose the couple pack or the friends pack.', 'Take turns being the subject across six questions.', 'Score a point for every correct guess.'],
    highlights: ['Answers revealed only after both players choose', 'Separate question packs for couples and friends', 'Take your time: the quiz waits if one of you drops out', 'Good for date nights on a video call'],
    faq: [{ q: 'Can we finish later?', a: 'Yes, as long as the room has not expired. Rooms with two players stay open for about two days after the last activity.' }, ...COMMON_FAQ],
  },
];

export const gamePath = (slug: string) => `/games/${slug}`;
