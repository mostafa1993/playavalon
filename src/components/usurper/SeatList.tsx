'use client';

import { Check, Crown, ScrollText, ShieldCheck, Skull } from 'lucide-react';
import { W } from '@/lib/usurper/names';
import { BALLOT_NAME, ROLE_TEXT } from '@/lib/usurper/text';
import type { UsurperView, UsurperViewPlayer } from '@/lib/usurper/types';

interface SeatListProps {
  view: UsurperView;
  /** Players that can be picked right now, for a nomination or a power */
  selectableIds: string[];
  selectedId: string | null;
  onSelect: (playerId: string) => void;
}

function RoleTag({ player }: { player: UsurperViewPlayer }) {
  if (!player.role) return null;
  const loyal = player.role === 'loyalist';
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        loyal ? 'bg-good/20 text-good-light' : 'bg-evil/20 text-evil-light'
      }`}
    >
      {ROLE_TEXT[player.role].name}
    </span>
  );
}

/**
 * The table: every player in seat order, with their office, their last ballot
 * and what is known about them.
 */
export function SeatList({ view, selectableIds, selectedId, onSelect }: SeatListProps) {
  const inElection = view.phase === 'election';
  const over = view.phase === 'game_over';
  const lastBallots = !inElection ? view.last_election?.ballots : undefined;
  const picking = selectableIds.length > 0;
  const nominating = view.phase === 'nomination';

  return (
    <div className="card p-3">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-avalon-gold">The {W.table}</h3>
        {view.last_election && !inElection && (
          <span className="text-[11px] text-avalon-text-muted">
            Last vote {view.last_election.passed ? 'passed' : 'failed'}
          </span>
        )}
      </div>

      <ul className="space-y-1">
        {view.players.map((player) => {
          const isMe = player.id === view.me.id;
          const selectable = selectableIds.includes(player.id);
          const selected = selectedId === player.id;
          const ballot = lastBallots?.[player.id];
          const termLimited =
            nominating && player.alive && !player.is_regent && !view.eligible_steward_ids.includes(player.id);

          const row = (
            <>
              <span className="w-5 flex-shrink-0 text-center font-mono text-xs text-avalon-text-muted">
                {player.seat}
              </span>

              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span
                  className={`truncate text-sm font-semibold ${
                    player.alive ? 'text-avalon-text' : 'text-avalon-text-muted line-through'
                  }`}
                >
                  {player.display_name}
                </span>
                {isMe && <span className="text-[11px] text-avalon-gold">you</span>}
                {!player.alive && <Skull size={13} className="flex-shrink-0 text-avalon-text-muted" />}
                {player.alive && !player.is_connected && !isMe && !over && (
                  <span
                    className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-avalon-text-muted"
                    title="Not on the page right now"
                  />
                )}
              </span>

              <span className="flex flex-shrink-0 flex-wrap items-center justify-end gap-1">
                {(!isMe || over) && <RoleTag player={player} />}
                {player.not_usurper && !over && (
                  <span title={`Not the ${W.usurper}`} className="text-good-light">
                    <ShieldCheck size={14} />
                  </span>
                )}
                {termLimited && (
                  <span
                    className="rounded bg-avalon-dark-lighter px-1.5 py-0.5 text-[10px] text-avalon-text-muted"
                    title={`Was in the last elected government, so can't be ${W.steward} this round`}
                  >
                    term limit
                  </span>
                )}
                {player.is_regent && !over && (
                  <span className="flex items-center gap-1 rounded bg-avalon-gold/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-avalon-gold">
                    <Crown size={11} /> {W.regent}
                  </span>
                )}
                {player.is_steward && !over && (
                  <span className="flex items-center gap-1 rounded bg-avalon-accent/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-300">
                    <ScrollText size={11} /> {inElection ? 'Nominee' : W.steward}
                  </span>
                )}
                {inElection && player.alive && (
                  <span
                    title={player.has_voted ? 'Has voted' : 'Still to vote'}
                    className={`flex h-4 w-4 items-center justify-center rounded-full ${
                      player.has_voted ? 'bg-good/30 text-good-light' : 'border border-avalon-dark-border'
                    }`}
                  >
                    {player.has_voted && <Check size={11} />}
                  </span>
                )}
                {ballot && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      ballot === 'aye' ? 'bg-good/20 text-good-light' : 'bg-evil/20 text-evil-light'
                    }`}
                  >
                    {BALLOT_NAME[ballot]}
                  </span>
                )}
              </span>
            </>
          );

          const base = 'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left';
          if (selectable) {
            return (
              <li key={player.id}>
                <button
                  type="button"
                  onClick={() => onSelect(player.id)}
                  aria-pressed={selected}
                  className={`${base} border transition-colors ${
                    selected
                      ? 'border-avalon-gold bg-avalon-gold/15'
                      : 'border-avalon-gold/40 hover:bg-avalon-gold/10'
                  }`}
                >
                  {row}
                </button>
              </li>
            );
          }
          return (
            <li
              key={player.id}
              className={`${base} border border-transparent ${picking ? 'opacity-50' : ''} ${
                isMe ? 'bg-avalon-midnight/40' : ''
              }`}
            >
              {row}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
