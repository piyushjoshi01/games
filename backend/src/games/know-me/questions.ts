export interface Question { id: string; self: string; about: string; options: [string, string, string, string] }
export type Pack = 'couple' | 'friends';

const q = (id: string, self: string, about: string, ...options: [string, string, string, string]): Question => ({ id, self, about, options });

/** `about` uses {name} for the person the question is about. */
const SHARED: Question[] = [
  q('sunday', 'Your ideal Sunday is…', "{name}'s ideal Sunday is…", 'Sleeping in', 'Out in nature', 'Seeing people', 'A personal project'),
  q('food', 'You could eat this forever:', '{name} could eat this forever:', 'Pizza', 'Noodles', 'A home-cooked favourite', 'Dessert'),
  q('stress', 'When you are stressed you…', 'When stressed, {name}…', 'Talk it out', 'Go quiet', 'Get busy', 'Snack and scroll'),
  q('trip', 'Your dream trip:', "{name}'s dream trip:", 'Beach', 'Mountains', 'Big city', 'Road trip'),
  q('morning', 'In the morning you are…', 'In the morning {name} is…', 'Cheerful', 'Silent until coffee', 'Rushing', 'Still asleep'),
  q('movie', 'Movie night, you pick…', 'On movie night {name} picks…', 'Comedy', 'Thriller', 'Romance', 'Animation'),
  q('money', 'You win a small lottery. First you…', '{name} wins a small lottery. First they…', 'Save it', 'Travel', 'Buy a gadget or treat', 'Share it'),
  q('power', 'Pick a superpower:', '{name} would pick:', 'Teleporting', 'Reading minds', 'Stopping time', 'Flying'),
  q('party', 'At a party you are…', 'At a party {name} is…', 'Centre of attention', 'In one deep chat', 'With the pet', 'Leaving early'),
  q('phone', 'The first app you open:', 'The first app {name} opens:', 'Messages', 'Social media', 'Email or work', 'News or weather'),
];

export const PACKS: Record<Pack, Question[]> = {
  couple: [
    ...SHARED,
    q('affection', 'You feel most loved by…', '{name} feels most loved by…', 'Kind words', 'Time together', 'Little gifts', 'Practical help'),
    q('date', 'Your favourite kind of date:', "{name}'s favourite kind of date:", 'Dinner out', 'Cooking at home', 'An adventure', 'A long walk and talk'),
    q('miss', 'Apart from each other, you miss most…', 'When apart, {name} misses most…', 'Hugs', 'Everyday chatter', 'Shared meals', 'Falling asleep together'),
    q('sorry', 'After a disagreement you…', 'After a disagreement {name}…', 'Apologise first', 'Need space', 'Use humour', 'Want to talk right away'),
  ],
  friends: [
    ...SHARED,
    q('plan', 'In a group plan you are the…', 'In a group plan {name} is the…', 'Organiser', 'Ideas person', 'Goes-along-with-it', 'Last-minute canceller'),
    q('late', 'Running late, you say…', 'Running late, {name} says…', '"5 mins away"', 'The honest ETA', 'Nothing at all', 'Never late'),
    q('help', 'A friend is upset. You…', 'A friend is upset. {name}…', 'Listens', 'Gives advice', 'Distracts them', 'Brings food'),
    q('karaoke', 'At karaoke you…', 'At karaoke {name}…', 'Grabs the mic', 'Does a duet', 'Cheers only', 'Hides'),
  ],
};
