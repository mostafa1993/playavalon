'use client';

import { Crown, Eye, Search, Shield, Skull, Sword, UserCheck, type LucideIcon } from 'lucide-react';
import {
  LOYAL_EDICTS_TO_WIN,
  UNREST_LIMIT,
  USURPER_CROWN_THRESHOLD,
  VETO_THRESHOLD,
} from '@/lib/usurper/setup';
import { W, label } from '@/lib/usurper/names';
import { POWER_TEXT } from '@/lib/usurper/text';
import type { Power, UsurperView } from '@/lib/usurper/types';

const POWER_ICON: Record<Power, LucideIcon> = {
  inquiry: Search,
  appointment: UserCheck,
  foresight: Eye,
  execution: Skull,
};

const SLOT = 'relative flex h-12 w-12 items-center justify-center rounded-full border-2 text-base font-bold transition-all duration-300';
const EMPTY = 'border-avalon-silver/30 bg-avalon-dark-blue text-avalon-silver/50';

/**
 * The board, drawn like Avalon's quest tracker: one row of circles for each
 * kind of edict, the score, and the unrest counter.
 */
export function EdictTracks({ board }: { board: UsurperView['board'] }) {
  return (
    <div className="rounded-xl border border-avalon-silver/20 bg-avalon-dark-blue/50 p-4">
      {/* Loyal edicts */}
      <div className="mb-3 flex justify-center gap-2">
        {Array.from({ length: LOYAL_EDICTS_TO_WIN }).map((_, i) => {
          const filled = i < board.loyal;
          const last = i === LOYAL_EDICTS_TO_WIN - 1;
          return (
            <div
              key={i}
              title={last ? `The 5th ${W.loyalEdict} wins the game for the ${W.loyalists}` : undefined}
              className={`${SLOT} ${filled ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400' : EMPTY}`}
            >
              {filled ? <Shield size={18} /> : last ? <Crown size={16} /> : i + 1}
            </div>
          );
        })}
      </div>

      {/* Traitor edicts, with the power each one brings */}
      <div className="mb-4 flex justify-center gap-2">
        {board.powers.map((power, i) => {
          const filled = i < board.traitor;
          const last = i === board.powers.length - 1;
          const PowerIcon = power ? POWER_ICON[power] : null;
          const title = last
            ? `The 6th ${W.traitorEdict} wins the game for the ${W.traitors}`
            : power
              ? `${POWER_TEXT[power].name}: ${POWER_TEXT[power].short}`
              : 'No power';
          return (
            <div
              key={i}
              title={title}
              className={`${SLOT} ${filled ? 'border-red-500 bg-red-500/20 text-red-400' : EMPTY}`}
            >
              {filled ? (
                <Sword size={18} />
              ) : last ? (
                <Crown size={16} />
              ) : PowerIcon ? (
                <PowerIcon size={16} />
              ) : (
                i + 1
              )}
            </div>
          );
        })}
      </div>

      {/* Score */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-full bg-emerald-500" />
          <span className="font-bold text-emerald-400">{board.loyal}</span>
          <span className="text-sm text-avalon-silver/60">{W.loyalEdicts}</span>
        </div>
        <div className="text-sm text-avalon-silver/40">vs</div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-avalon-silver/60">{W.traitorEdicts}</span>
          <span className="font-bold text-red-400">{board.traitor}</span>
          <div className="h-3 w-3 rounded-full bg-red-500" />
        </div>
      </div>

      {/* Unrest */}
      <div
        className="flex items-center justify-center gap-2"
        title={`Each government that fails adds one. The third in a row passes the top ${W.edict} of the deck.`}
      >
        <span className="text-xs text-avalon-silver/60">{label(W.unrest)}:</span>
        <div className="flex gap-1">
          {Array.from({ length: UNREST_LIMIT }).map((_, i) => (
            <div
              key={i}
              className={`flex h-5 w-5 items-center justify-center rounded-full border text-xs transition-all duration-300 ${
                i < board.unrest
                  ? 'border-red-500 bg-red-500/30 text-red-400'
                  : 'border-avalon-silver/30 bg-avalon-dark-blue text-avalon-silver/40'
              }`}
            >
              {i + 1}
            </div>
          ))}
        </div>
        {board.unrest === UNREST_LIMIT - 1 && (
          <span className="ml-2 animate-pulse text-xs text-red-400">Danger!</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-[11px] text-avalon-silver/60">
        <span className={board.traitor >= USURPER_CROWN_THRESHOLD ? 'font-semibold text-red-400' : ''}>
          From {USURPER_CROWN_THRESHOLD}: the {W.usurper} wins if elected {W.steward}
        </span>
        <span className={board.veto_unlocked ? 'font-semibold text-red-400' : ''}>
          From {VETO_THRESHOLD}: {W.veto}
        </span>
        <span>
          Deck {board.deck_count} · Discards {board.discard_count}
        </span>
      </div>
    </div>
  );
}
