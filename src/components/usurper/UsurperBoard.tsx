'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Skull, VenetianMask } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { usePlayAgain } from '@/hooks/usePlayAgain';
import { W } from '@/lib/usurper/names';
import { GAME_NAME } from '@/lib/usurper/text';
import type { UsurperAction, UsurperGameResponse } from '@/lib/usurper/types';
import { ActionPanel } from './ActionPanel';
import { Credit } from './Credit';
import { EdictTracks } from './EdictTracks';
import { GameLog } from './GameLog';
import { RoleModal } from './RoleModal';
import { SeatList } from './SeatList';
import { UsurperGameOver } from './UsurperGameOver';
import { UsurperRules } from './UsurperRules';

interface UsurperBoardProps {
  game: UsurperGameResponse;
  acting: boolean;
  actionError: string | null;
  act: (action: UsurperAction) => Promise<boolean>;
  sawGameEnd: boolean;
}

/** Remembers, per game and browser, that the player has seen their role */
function roleSeenKey(gameId: string): string {
  return `usurper:role-seen:${gameId}`;
}

/**
 * A Usurper game: the board, the council, and the controls of whoever moves.
 */
export function UsurperBoard({ game, acting, actionError, act, sawGameEnd }: UsurperBoardProps) {
  const { view } = game;
  const over = view.phase === 'game_over';

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRole, setShowRole] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Lives here, not in the game-over card, so a remount can't retry a move
  const playAgain = usePlayAgain({
    playAgainUrl: `/api/usurper/${game.game_id}/play-again`,
    nextRoom: game.next_room,
    sawGameEnd,
    endedAt: game.ended_at,
  });

  // A pick belongs to one decision
  useEffect(() => {
    setSelectedId(null);
  }, [view.phase, view.round]);

  // The role opens by itself the first time the player sees this game
  useEffect(() => {
    if (over) return;
    try {
      if (!window.localStorage.getItem(roleSeenKey(game.game_id))) {
        setShowRole(true);
      }
    } catch {
      setShowRole(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.game_id]);

  const closeRole = () => {
    setShowRole(false);
    try {
      window.localStorage.setItem(roleSeenKey(game.game_id), '1');
    } catch {
      // Private browsing: the role opens again on the next visit
    }
  };

  const iAmRegent = view.me.id === view.regent_id;
  const selectableIds = !iAmRegent
    ? []
    : view.phase === 'nomination'
      ? view.eligible_steward_ids
      : view.phase === 'power'
        ? view.power_target_ids
        : [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h1 className="font-display text-lg font-bold uppercase tracking-wide text-avalon-gold">{GAME_NAME}</h1>
          {game.room_code && (
            <span className="font-mono text-xs text-avalon-text-muted">{game.room_code}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!over && (
            <button
              type="button"
              onClick={() => setShowRole(true)}
              className="inline-flex items-center gap-1 rounded-md border border-avalon-dark-border px-2 py-1 text-xs text-avalon-text-secondary transition-colors hover:bg-avalon-dark-lighter hover:text-avalon-gold"
            >
              <VenetianMask size={13} /> My role
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex items-center gap-1 rounded-md border border-avalon-dark-border px-2 py-1 text-xs text-avalon-text-secondary transition-colors hover:bg-avalon-dark-lighter hover:text-avalon-gold"
          >
            <BookOpen size={13} /> Rules
          </button>
        </div>
      </div>

      {!over && !view.me.alive && (
        <div className="flex items-center gap-2 rounded-lg border border-avalon-dark-border bg-avalon-navy/60 px-3 py-2 text-sm text-avalon-text-secondary">
          <Skull size={16} className="flex-shrink-0" />
          You were {W.executed}. You can watch, but you may not speak, vote or hold office.
        </div>
      )}

      {over ? (
        <UsurperGameOver view={view} playAgain={playAgain} />
      ) : (
        <ActionPanel view={view} selectedId={selectedId} acting={acting} actionError={actionError} act={act} />
      )}

      <EdictTracks board={view.board} />

      <SeatList view={view} selectableIds={selectableIds} selectedId={selectedId} onSelect={setSelectedId} />

      <GameLog view={view} defaultOpen={over} />

      <Credit className="px-1 pt-1" />

      {!over && <RoleModal view={view} isOpen={showRole} onClose={closeRole} />}

      <Modal
        isOpen={showRules}
        onClose={() => setShowRules(false)}
        title={<><BookOpen size={16} className="inline" /> {GAME_NAME}: the rules</>}
        size="lg"
        scrollable
      >
        <UsurperRules />
      </Modal>
    </div>
  );
}
