/**
 * Support the game: a donation through PayPal (the button opens PayPal.Me;
 * the QR code opens the PayPal app). Nothing about money passes through the app.
 */

import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, Heart, Server, Sparkles, Video } from 'lucide-react';

export const metadata = { title: 'Support · Avalon' };

const PAYPAL_URL = 'https://paypal.me/amordad';

const COSTS = [
  { icon: Server, text: 'The server the game, voice and video run on' },
  { icon: Sparkles, text: 'The AI: reviews, the AI players, and the stats chat' },
  { icon: Video, text: 'Speech recognition and the AI players’ voices' },
];

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-avalon-midnight pb-16">
      <header className="sticky top-0 z-30 border-b border-avalon-dark-border/30 bg-avalon-midnight/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-1.5 text-sm text-avalon-text-muted hover:text-avalon-gold">
            <ArrowLeft size={16} aria-hidden /> Home
          </Link>
          <h1 className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-avalon-gold">
            <Heart size={20} aria-hidden /> SUPPORT
          </h1>
          <span className="w-14" aria-hidden />
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 pt-8">
        <section className="rounded-2xl border border-avalon-gold/30 bg-avalon-navy p-6 text-center shadow-lg shadow-black/20 sm:p-8">
          <Heart className="mx-auto text-rose-400" size={36} fill="currentColor" aria-hidden />
          <h2 className="mt-4 text-2xl font-semibold text-avalon-text">Enjoying the game?</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-avalon-text-secondary">
            Avalon is free, with no ads. If you&apos;d like to help keep it running and growing, any amount is warmly welcome.
          </p>
          <a
            href={PAYPAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-avalon-gold px-6 py-3 font-semibold text-avalon-midnight shadow-lg shadow-amber-900/30 transition hover:bg-avalon-gold-light focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Donate with PayPal <ExternalLink size={16} aria-hidden />
          </a>
          <p className="mt-2 text-xs text-avalon-text-muted">Opens PayPal in a new tab</p>
        </section>

        <div className="grid gap-6 sm:grid-cols-2">
          <section className="rounded-2xl border border-avalon-dark-border/40 bg-avalon-navy/60 p-5 text-center">
            <h3 className="text-sm font-semibold text-avalon-text">On your phone?</h3>
            <p className="mt-1 text-xs text-avalon-text-muted">Scan with your camera or the PayPal app</p>
            <Image
              src="/support/paypal-qr.png"
              alt="QR code for donating with PayPal"
              width={480}
              height={480}
              className="mx-auto mt-4 h-44 w-44 rounded-xl bg-white p-1"
            />
          </section>
          <section className="rounded-2xl border border-avalon-dark-border/40 bg-avalon-navy/60 p-5">
            <h3 className="text-sm font-semibold text-avalon-text">Where it goes</h3>
            <ul className="mt-3 space-y-3">
              {COSTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3 text-sm text-avalon-text-secondary">
                  <Icon size={16} className="mt-0.5 shrink-0 text-avalon-gold" aria-hidden />
                  {text}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <p className="text-center text-xs text-avalon-text-muted">Thank you for playing. ♥</p>
      </main>
    </div>
  );
}
