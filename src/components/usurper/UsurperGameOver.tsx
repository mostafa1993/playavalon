'use client';

import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { PlayAgainControls } from '@/hooks/usePlayAgain';
import { ROLE_TEXT, TEAM_NAME, WIN_REASON_TEXT } from '@/lib/usurper/text';
import type { UsurperView } from '@/lib/usurper/types';

interface UsurperGameOverProps {
  view: UsurperView;
  playAgain: PlayAgainControls;
}

/**
 * The end of the game: who won and why, and every role.
 */
export function UsurperGameOver({ view, playAgain }: UsurperGameOverProps) {
  const loyalistsWon = view.winner === 'loyalists';
  const myTeam = ROLE_TEXT[view.me.role].team;
  const iWon = view.winner !== null && view.winner === myTeam;

  // Loyalists first, then the Traitors, the Usurper last
  const order = { loyalist: 0, traitor: 1, usurper: 2 };
  const players = [...view.players].sort((a, b) => {
    const ra = a.role ? order[a.role] : 3;
    const rb = b.role ? order[b.role] : 3;
    return ra - rb || a.seat - b.seat;
  });

  return (
    <div className="card space-y-4 p-5 text-center">
      {view.winner ? (
        <div
          className={`rounded-xl border-2 px-4 py-5 ${
            loyalistsWon ? 'border-good bg-good/15' : 'border-evil bg-evil/15'
          }`}
        >
          <p className={`font-display text-3xl font-bold ${loyalistsWon ? 'text-good-light' : 'text-evil-light'}`}>
            {TEAM_NAME[view.winner]} win
          </p>
          <p className="mt-1 text-sm text-avalon-text-secondary">
            {view.win_reason ? WIN_REASON_TEXT[view.win_reason] : ''}
          </p>
          <p className="mt-2 text-sm font-semibold text-avalon-text">
            {iWon ? 'Your side won.' : 'Your side lost.'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border-2 border-avalon-dark-border px-4 py-5">
          <p className="font-display text-2xl font-bold text-avalon-text">Game abandoned</p>
          <p className="mt-1 text-sm text-avalon-text-secondary">{WIN_REASON_TEXT.abandoned}</p>
        </div>
      )}

      <ul className="space-y-1 text-left">
        {players.map((player) => {
          const role = player.role ? ROLE_TEXT[player.role] : null;
          const loyal = role?.team === 'loyalists';
          return (
            <li
              key={player.id}
              className="flex items-center justify-between rounded-lg bg-avalon-midnight/50 px-3 py-1.5 text-sm"
            >
              <span className={`font-semibold ${player.alive ? 'text-avalon-text' : 'text-avalon-text-muted line-through'}`}>
                {player.display_name}
                {player.id === view.me.id && <span className="ml-1.5 text-[11px] font-normal text-avalon-gold no-underline">you</span>}
              </span>
              {role && (
                <span className={`font-bold ${loyal ? 'text-good-light' : 'text-evil-light'}`}>{role.name}</span>
              )}
            </li>
          );
        })}
      </ul>

      {/* Play again: open the next game while there is none, or join it */}
      <div className="flex flex-col items-center gap-2">
        {playAgain.busy ? (
          <p className="text-sm text-avalon-silver/80">Joining the next game…</p>
        ) : !playAgain.hasNextRoom ? (
          <Button variant="primary" size="sm" onClick={playAgain.playAgain}>
            <RotateCcw size={14} />
            Play again
          </Button>
        ) : playAgain.action === 'offer_join' ? (
          <Button variant="primary" size="sm" onClick={playAgain.joinNextGame}>
            Join next game
          </Button>
        ) : null}
        {playAgain.error && <p className="text-sm text-red-400">{playAgain.error}</p>}
        <Link href="/" className="text-sm text-avalon-text-muted hover:text-avalon-gold">
          Back to home
        </Link>
      </div>
    </div>
  );
}
