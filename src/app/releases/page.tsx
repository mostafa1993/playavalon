/**
 * What's new: every release, newest first (src/lib/releases.ts).
 */

import Link from 'next/link';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { RELEASES } from '@/lib/releases';

export const metadata = { title: "What's new · Avalon" };

const dateLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function ReleasesPage() {
  return (
    <div className="min-h-screen bg-avalon-midnight pb-16">
      <header className="sticky top-0 z-30 border-b border-avalon-dark-border/30 bg-avalon-midnight/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-1.5 text-sm text-avalon-text-muted hover:text-avalon-gold">
            <ArrowLeft size={16} aria-hidden /> Home
          </Link>
          <h1 className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-avalon-gold">
            <Sparkles size={20} aria-hidden /> WHAT&apos;S NEW
          </h1>
          <span className="w-14" aria-hidden />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-8">
        <p className="mb-8 text-sm text-avalon-text-muted">Every release of the game, and what it brought.</p>
        <ol className="relative space-y-6 border-l border-avalon-dark-border/50 pl-6 sm:pl-8">
          {RELEASES.map((r, i) => (
            <li key={r.version} id={`v${r.version}`} className="relative scroll-mt-20">
              <span
                className={`absolute -left-[31px] top-5 h-3.5 w-3.5 rounded-full border-2 sm:-left-[39px] ${
                  i === 0 ? 'border-avalon-gold bg-avalon-gold shadow-[0_0_12px_rgba(245,158,11,0.6)]' : 'border-avalon-dark-border bg-avalon-midnight'
                }`}
                aria-hidden
              />
              <article className={`rounded-2xl border p-5 shadow-lg shadow-black/20 ${i === 0 ? 'border-avalon-gold/40 bg-avalon-navy' : 'border-avalon-dark-border/40 bg-avalon-navy/60'}`}>
                <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className={`rounded-full px-2.5 py-0.5 font-mono text-sm font-semibold ${i === 0 ? 'bg-avalon-gold text-avalon-midnight' : 'bg-avalon-dark-lighter text-avalon-text'}`}>
                    v{r.version}
                  </span>
                  {i === 0 && <span className="rounded-full border border-avalon-gold/50 px-2 py-0.5 text-xs font-medium text-avalon-gold">Latest</span>}
                  <time dateTime={r.date} className="text-sm text-avalon-text-muted">
                    {dateLabel(r.date)}
                  </time>
                </header>
                <h2 className="mt-3 text-lg font-semibold text-avalon-text">{r.title}</h2>
                <ul className="mt-2 space-y-1.5">
                  {r.highlights.map((h) => (
                    <li key={h} className="flex gap-2.5 text-sm leading-relaxed text-avalon-text-secondary">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-avalon-gold/70" aria-hidden />
                      {h}
                    </li>
                  ))}
                </ul>
              </article>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
