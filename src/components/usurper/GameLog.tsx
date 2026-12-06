'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { describeLogEntry } from '@/lib/usurper/text';
import type { UsurperView } from '@/lib/usurper/types';

/**
 * The game's public history, newest round first.
 */
export function GameLog({ view, defaultOpen = false }: { view: UsurperView; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const name = (id: string) => view.players.find((p) => p.id === id)?.display_name ?? 'Someone';

  const rounds = new Map<number, string[]>();
  for (const entry of view.log) {
    const lines = rounds.get(entry.round) ?? [];
    lines.push(describeLogEntry(entry, name));
    rounds.set(entry.round, lines);
  }
  const newestFirst = [...rounds.entries()].sort((a, b) => b[0] - a[0]);

  return (
    <div className="card p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 text-left"
      >
        {open ? (
          <ChevronDown size={16} className="text-avalon-text-muted" />
        ) : (
          <ChevronRight size={16} className="text-avalon-text-muted" />
        )}
        <span className="text-xs font-bold uppercase tracking-wider text-avalon-gold">History</span>
        <span className="text-xs text-avalon-text-muted">
          {view.log.length} {view.log.length === 1 ? 'event' : 'events'}
        </span>
      </button>

      {open && (
        <div className="mt-3 max-h-72 space-y-3 overflow-y-auto pr-1">
          {newestFirst.length === 0 && (
            <p className="text-sm text-avalon-text-muted">Nothing has happened yet.</p>
          )}
          {newestFirst.map(([round, lines]) => (
            <div key={round}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-avalon-text-muted">
                Round {round}
              </p>
              <ul className="mt-1 space-y-0.5 text-sm text-avalon-text-secondary">
                {lines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
