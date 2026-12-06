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

/**
 * The board: the two edict tracks, the unrest counter and the piles.
 */
export function EdictTracks({ board }: { board: UsurperView['board'] }) {
  return (
    <div className="card space-y-3 p-3">
      {/* Loyal track */}
      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-good-light">{W.loyalEdicts}</h3>
          <span className="text-xs text-avalon-text-muted">
            {board.loyal}/{LOYAL_EDICTS_TO_WIN}
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {Array.from({ length: LOYAL_EDICTS_TO_WIN }).map((_, i) => {
            const filled = i < board.loyal;
            const last = i === LOYAL_EDICTS_TO_WIN - 1;
            return (
              <div
                key={i}
                title={last ? `The 5th ${W.loyalEdict} wins the game for the ${W.loyalists}` : undefined}
                className={`flex h-12 items-center justify-center rounded-md border-2 ${
                  filled
                    ? 'border-good bg-good text-white'
                    : 'border-dashed border-good/40 text-good/50'
                }`}
              >
                {filled ? <Shield size={18} /> : last ? <Crown size={16} /> : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Traitor track */}
      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-evil-light">{W.traitorEdicts}</h3>
          <span className="text-xs text-avalon-text-muted">
            {board.traitor}/{board.powers.length}
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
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
                className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-md border-2 ${
                  filled
                    ? 'border-evil bg-evil text-white'
                    : 'border-dashed border-evil/40 text-evil/60'
                }`}
              >
                {filled ? (
                  <Sword size={18} />
                ) : last ? (
                  <Crown size={16} />
                ) : PowerIcon ? (
                  <PowerIcon size={16} />
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-avalon-text-muted">
          <span className={board.traitor >= USURPER_CROWN_THRESHOLD ? 'font-semibold text-evil-light' : ''}>
            From {USURPER_CROWN_THRESHOLD}: the {W.usurper} wins if elected {W.steward}
          </span>
          <span className={board.veto_unlocked ? 'font-semibold text-evil-light' : ''}>
            From {VETO_THRESHOLD}: {W.veto}
          </span>
        </div>
      </div>

      {/* Unrest and the piles */}
      <div className="flex items-center justify-between border-t border-avalon-dark-border/60 pt-2 text-xs">
        <div
          className="flex items-center gap-2"
          title={`Each government that fails adds one. The third in a row passes the top ${W.edict} of the deck.`}
        >
          <span className="font-semibold uppercase tracking-wider text-avalon-text-muted">{label(W.unrest)}</span>
          <span className="flex gap-1">
            {Array.from({ length: UNREST_LIMIT }).map((_, i) => (
              <span
                key={i}
                className={`h-3 w-3 rounded-full border ${
                  i < board.unrest
                    ? 'border-avalon-gold bg-avalon-gold'
                    : 'border-avalon-dark-border bg-avalon-midnight'
                }`}
              />
            ))}
          </span>
        </div>
        <span className="text-avalon-text-muted">
          Deck {board.deck_count} · Discards {board.discard_count}
        </span>
      </div>
    </div>
  );
}
