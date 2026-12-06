'use client';

import { useState, type ReactNode } from 'react';
import { Settings2, ChevronDown, ChevronRight } from 'lucide-react';
import { MAX_PLAYERS, MIN_PLAYERS } from '@/lib/utils/constants';

/**
 * The parts of the lobby's "Edit setup" card that every game shares: the card
 * that opens and closes, the number of players, and the number of bots.
 * Each game's editor puts its own fields between them.
 */

/** The collapsed "Edit setup" card; its fields show once it is opened */
export function SetupCard({ children }: { children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="card py-3 px-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2">
          <Settings2 size={16} className="text-avalon-gold" />
          <p className="text-sm font-semibold text-avalon-text">Edit setup</p>
        </div>
        {expanded ? (
          <ChevronDown size={16} className="text-avalon-silver/80" />
        ) : (
          <ChevronRight size={16} className="text-avalon-silver/80" />
        )}
      </button>

      {expanded && <div className="mt-3 space-y-4">{children}</div>}
    </div>
  );
}

/**
 * The lowest number of players a room can be set to: those staying seated
 * (people, and the bots the draft keeps), and never fewer than the game needs.
 */
export function lowestPlayerCount(peopleSeated: number, botsSeated: number, draftBots: number): number {
  return Math.max(peopleSeated + Math.min(botsSeated, draftBots), MIN_PLAYERS);
}

interface PlayerCountFieldProps {
  value: number;
  /** From lowestPlayerCount */
  lowerBound: number;
  /** The teams at this count, shown beside the label */
  teams: ReactNode;
  onChange: (count: number) => void;
}

export function PlayerCountField({ value, lowerBound, teams, onChange }: PlayerCountFieldProps) {
  const options = Array.from({ length: MAX_PLAYERS - lowerBound + 1 }, (_, i) => lowerBound + i);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-avalon-silver/80">Players</p>
        <p className="text-xs font-bold">{teams}</p>
      </div>
      <div className="grid grid-cols-6 gap-2">
        {options.map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => onChange(num)}
            aria-pressed={value === num}
            className={`
              py-2 rounded-md font-display text-base font-bold transition-all
              ${value === num
                ? 'bg-avalon-gold text-avalon-midnight'
                : 'bg-avalon-midnight border border-avalon-silver/30 text-avalon-silver hover:border-avalon-gold/50'
              }
            `}
          >
            {num}
          </button>
        ))}
      </div>
      {lowerBound > MIN_PLAYERS && (
        <p className="mt-1 text-[11px] text-avalon-silver/70">
          Can&apos;t go below {lowerBound} — that many are staying in the room. Have
          someone leave, or lower the bots, to reduce further.
        </p>
      )}
    </div>
  );
}

interface BotCountFieldProps {
  value: number;
  /** The seats people haven't taken */
  max: number;
  /** Bots in the room now: a lower count sends the newest away */
  botsSeated: number;
  onChange: (count: number) => void;
}

export function BotCountField({ value, max, botsSeated, onChange }: BotCountFieldProps) {
  return (
    <div className="flex items-center justify-between gap-3 pt-1">
      <div>
        <div className="text-sm font-semibold text-avalon-text">🤖 Bots (auto-fill empty seats)</div>
        <div className="text-xs text-avalon-silver/80 mt-0.5">
          {max > 0
            ? `0 = people only. Up to ${max}: the seats people haven't taken.`
            : 'Every seat is taken by people. Add players to make room for bots.'}
          {botsSeated > value && ` Saving sends ${botsSeated - value} bot(s) away.`}
        </div>
      </div>
      <input
        type="number"
        min={0}
        max={max}
        value={value}
        disabled={max === 0 && value === 0}
        aria-label="Bots"
        onChange={(e) => {
          const v = parseInt(e.target.value, 10);
          onChange(Number.isNaN(v) ? 0 : Math.min(max, Math.max(0, v)));
        }}
        className="w-16 px-3 py-2 text-center text-lg font-display font-bold bg-avalon-midnight border border-avalon-silver/30 text-avalon-gold rounded-md focus:border-avalon-gold focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed"
      />
    </div>
  );
}
