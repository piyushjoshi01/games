import Link from 'next/link';
import { GAME_PAGES, gamePath } from '@/lib/seo';
import { GAME_INFO } from '@/lib/games';

export function HomeIntro() {
  return (
    <section className="mx-auto w-full max-w-5xl border-t border-line px-4 py-10">
      <h1 className="heading text-2xl">Online games for two: long-distance couples and friends</h1>
      <p className="mt-3 max-w-2xl text-muted">
        Closer is a free place to play live two-player games when you are not in the same room. Open a private room, share the code, and
        compete or team up from any phone or computer. No download and no sign-up, just a nickname.
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {GAME_PAGES.map((g) => (
          <li key={g.slug} className="panel p-4">
            <h2 className="heading text-base"><Link href={gamePath(g.slug)} className="hover:text-primary">{g.heading}</Link></h2>
            <p className="mt-2 text-sm text-muted">{g.description}</p>
            <Link href={gamePath(g.slug)} className="mt-3 inline-block text-sm font-medium text-primary hover:underline">How to play {GAME_INFO[g.type].title}</Link>
          </li>
        ))}
      </ul>
      <h2 className="heading mt-8 text-lg">How it works</h2>
      <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-muted">
        <li>Choose a nickname and a game.</li>
        <li>Create a private room and send the invite link to your partner or friend.</li>
        <li>Play live. Results, streaks and achievements are saved for rematches.</li>
      </ol>
    </section>
  );
}
