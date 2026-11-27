'use client';

/**
 * The stats dashboard's building blocks: the outcome colours (checked for
 * colour-blind separation on the app's dark surfaces), cards, stat tiles and
 * the segmented bar with its tooltip.
 */

import { useState, type ReactNode } from 'react';
import type { Outcome } from '@/lib/stats/types';
import type { OutcomeCounts } from '@/lib/stats/aggregate';

export const OUTCOME_STYLE: Record<Outcome, { color: string; label: string; short: string }> = {
  good: { color: '#0ea5e9', label: 'Good won', short: 'Good' },
  evil_quests: { color: '#ea580c', label: 'Evil by failed quests', short: 'Quests' },
  evil_merlin: { color: '#9887ef', label: 'Evil found Merlin', short: 'Merlin hunt' },
  evil_rejections: { color: '#e24d8b', label: 'Evil by 5 rejections', short: 'Rejections' },
};
export const OUTCOME_KEYS: Outcome[] = ['good', 'evil_quests', 'evil_merlin', 'evil_rejections'];

export const TEAM_COLOR = { good: '#0ea5e9', evil: '#ea580c' } as const;

/** White or near-black on a fill, by the fill's luminance. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.28 ? '#0f172a' : '#ffffff';
}

export const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '–');

export function Card({ title, subtitle, icon, action, children, className = '' }: { title?: string; subtitle?: string; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-avalon-dark-border/40 bg-avalon-navy/70 p-4 sm:p-6 shadow-lg shadow-black/20 ${className}`}>
      {(title || action) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="flex items-center gap-2 text-base font-semibold text-avalon-text sm:text-lg">
                {icon && <span className="text-avalon-gold">{icon}</span>}
                {title}
              </h2>
            )}
            {subtitle && <p className="mt-0.5 text-sm text-avalon-text-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatTile({ label, value, hint, accent, className = '' }: { label: string; value: string; hint?: string; accent?: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-avalon-dark-border/40 bg-avalon-navy/70 p-4 ${className}`}>
      {accent && <span className="absolute inset-x-0 top-0 h-1" style={{ background: accent }} aria-hidden />}
      <p className="text-xs font-medium text-avalon-text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-avalon-text sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-avalon-text-muted">{hint}</p>}
    </div>
  );
}

export function Legend({ items }: { items: Array<{ color: string; label: string }> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-avalon-text-secondary">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * One whole split into parts: how a group of games ended. Tall shows each
 * part's share inside it where it fits; every part gives its name, count and
 * share on hover, focus or tap.
 */
export function OutcomeBar({ counts, tall = false, label }: { counts: OutcomeCounts; tall?: boolean; label: string }) {
  const [active, setActive] = useState<Outcome | null>(null);
  const parts = OUTCOME_KEYS.filter((k) => counts[k] > 0);
  if (counts.total === 0) return <div className="h-3 rounded-full bg-avalon-dark-lighter/50" aria-label={`${label}: no games`} />;
  let start = 0;
  const placed = parts.map((k) => {
    const share = counts[k] / counts.total;
    const p = { k, share, start };
    start += share;
    return p;
  });
  const shown = placed.find((p) => p.k === active);
  return (
    <div className="relative" onMouseLeave={() => setActive(null)}>
      <div className={`flex w-full gap-[2px] ${tall ? 'h-7' : 'h-3'}`} role="img" aria-label={`${label}: ${parts.map((k) => `${OUTCOME_STYLE[k].label} ${counts[k]}`).join(', ')} of ${counts.total} games`}>
        {placed.map(({ k, share }) => (
          <button
            key={k}
            type="button"
            className={`h-full ${tall ? 'rounded-[4px]' : 'rounded-full'} outline-none transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-avalon-gold`}
            style={{ width: `${share * 100}%`, background: OUTCOME_STYLE[k].color, color: inkOn(OUTCOME_STYLE[k].color) }}
            onMouseEnter={() => setActive(k)}
            onFocus={() => setActive(k)}
            onBlur={() => setActive(null)}
            onClick={() => setActive((a) => (a === k ? null : k))}
            aria-label={`${OUTCOME_STYLE[k].label}: ${counts[k]} of ${counts.total} (${pct(counts[k], counts.total)})`}
          >
            {tall && share >= 0.1 && <span className="block px-2 text-left text-xs font-semibold tabular-nums">{pct(counts[k], counts.total)}</span>}
          </button>
        ))}
      </div>
      {shown && (
        <div
          className="pointer-events-none absolute bottom-full z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-avalon-dark-border bg-avalon-midnight px-3 py-2 text-xs shadow-xl"
          style={{ left: `${Math.min(85, Math.max(15, (shown.start + shown.share / 2) * 100))}%` }}
          role="tooltip"
        >
          <span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: OUTCOME_STYLE[shown.k].color }} />
          <span className="text-avalon-text">{OUTCOME_STYLE[shown.k].label}</span>
          <span className="ml-2 tabular-nums text-avalon-text-muted">
            {counts[shown.k]} of {counts.total} · {pct(counts[shown.k], counts.total)}
          </span>
        </div>
      )}
    </div>
  );
}

/** A thin bar from 0 to 100%, for a rate beside its number. */
export function Meter({ value, color }: { value: number | null; color: string }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-avalon-dark-lighter/60" aria-hidden>
      {value !== null && <div className="h-full rounded-full" style={{ width: `${Math.max(2, value * 100)}%`, background: color }} />}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-avalon-dark-border/60 bg-avalon-midnight/60 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${value === o.value ? 'bg-avalon-gold text-avalon-midnight font-semibold' : 'text-avalon-text-muted hover:text-avalon-text'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Initials({ name, isBot }: { name: string; isBot: boolean }) {
  // The first letter of each word: a name may start with a mark or an invisible joiner.
  const letters = name.split(/\s+/).map((w) => w.match(/\p{L}/u)?.[0] ?? '').join('').slice(0, 2).toUpperCase() || '?';
  return (
    <span
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${isBot ? 'bg-violet-500/20 text-violet-200' : 'bg-avalon-gold/15 text-avalon-gold-light'}`}
      aria-hidden
    >
      {isBot ? '🤖' : letters}
    </span>
  );
}
