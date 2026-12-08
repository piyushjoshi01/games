import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { GAME_PAGES, gamePath } from '@/lib/seo';
import { GAME_INFO } from '@/lib/games';
import { OG_BASE } from '@/lib/site';
import { Logo } from '@/components/ui';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => GAME_PAGES.map((g) => ({ slug: g.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const g = GAME_PAGES.find((x) => x.slug === slug);
  if (!g) return {};
  return {
    title: g.title,
    description: g.description,
    alternates: { canonical: gamePath(g.slug) },
    openGraph: { ...OG_BASE, title: g.title, description: g.description, url: gamePath(g.slug) },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const g = GAME_PAGES.find((x) => x.slug === slug);
  if (!g) notFound();
  const info = GAME_INFO[g.type];
  const play = (
    <Link href={`/?game=${g.type}`} className="btn btn-primary !px-8 !py-3 text-lg">Play {info.title} <ArrowRight size={18} /></Link>
  );
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5">
      <Link href="/" aria-label="Closer home"><Logo /></Link>
      <header className={`panel mt-5 bg-gradient-to-br p-6 text-white ${info.accent}`}>
        <h1 className="heading text-3xl italic">{g.heading}</h1>
        <p className="mt-2 text-white/90">{info.modes} · 2 players · free in your browser</p>
      </header>
      <p className="mt-5 text-muted">{g.intro}</p>
      <div className="mt-5">{play}</div>

      <h2 className="heading mt-8 text-xl">How to play</h2>
      <ol className="mt-2 list-inside list-decimal space-y-1 text-muted">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>

      <h2 className="heading mt-8 text-xl">What you get</h2>
      <ul className="mt-2 list-inside list-disc space-y-1 text-muted">{g.highlights.map((s) => <li key={s}>{s}</li>)}</ul>

      <h2 className="heading mt-8 text-xl">Questions</h2>
      <dl className="mt-2 space-y-3">
        {g.faq.map((f) => (
          <div key={f.q} className="panel p-4"><dt className="font-semibold">{f.q}</dt><dd className="mt-1 text-sm text-muted">{f.a}</dd></div>
        ))}
      </dl>
      <div className="mt-6">{play}</div>

      <nav aria-label="Other games" className="mt-10 border-t border-line pt-4">
        <p className="eyebrow">More games for two</p>
        <ul className="mt-2 space-y-1">
          {GAME_PAGES.filter((x) => x.slug !== g.slug).map((x) => <li key={x.slug}><Link href={gamePath(x.slug)} className="text-primary hover:underline">{x.heading}</Link></li>)}
        </ul>
      </nav>
      {g.note && <p className="mt-6 text-xs text-muted">{g.note}</p>}
    </main>
  );
}
