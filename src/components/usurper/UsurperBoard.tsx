'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Eye, Skull } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { usePlayAgain } from '@/hooks/usePlayAgain';
import { W } from '@/lib/usurper/names';
import { BALLOT_NAME, GAME_NAME, describePhase } from '@/lib/usurper/text';
import type { UsurperAction, UsurperGameResponse } from '@/lib/usurper/types';
import { ActionPanel } from './ActionPanel';
import { Credit } from './Credit';
import { EdictTracks } from './EdictTracks';
import { GameLog } from './GameLog';
import { RoleModal } from './RoleModal';
import { UsurperGameOver } from './UsurperGameOver';
import { UsurperRules } from './UsurperRules';
import { UsurperTable } from './UsurperTable';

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

/** Remembers, per game and browser, how many elections the player has seen the votes of */
function votesSeenKey(gameId: string): string {
  return `usurper:votes-seen:${gameId}`;
}

/** How long the table shows the votes of an election, as in Avalon */
const VOTE_REVEAL_MS = 10000;

/**
 * A Usurper game, laid out like an Avalon game: the board on top, then the
 * round table with the controls of whoever moves under it.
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

  // The table shows the votes of each election once, for a moment
  const [showVotes, setShowVotes] = useState(false);
  const electionCount = view.log.filter((entry) => entry.type === 'election').length;
  useEffect(() => {
    if (electionCount === 0) return;
    let seen = 0;
    try {
      seen = Number(window.localStorage.getItem(votesSeenKey(game.game_id)) ?? 0);
    } catch {
      // Private browsing: the votes of the last election show again after a reload
    }
    if (electionCount <= seen) return;
    try {
      window.localStorage.setItem(votesSeenKey(game.game_id), String(electionCount));
    } catch {
      // As above
    }
    setShowVotes(true);
    const timer = setTimeout(() => setShowVotes(false), VOTE_REVEAL_MS);
    return () => clearTimeout(timer);
  }, [electionCount, game.game_id]);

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

  const phase = describePhase(view);
  const election = view.last_election;
  // A new vote hides the last one's ballots at once
  const votesShown = showVotes && election !== null && view.phase !== 'election';
  const ayes = election ? Object.values(election.ballots).filter((ballot) => ballot === 'aye').length : 0;

  return (
    <div className="space-y-4">
      {/* Compact header */}
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <h1 className="text-lg font-bold text-avalon-gold">{phase.name}</h1>
          <p className="text-xs text-avalon-text-muted">
            {phase.description}
            {game.room_code && <span className="ml-2 font-mono">· {game.room_code}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="px-2 py-1.5 text-xs rounded-md border border-avalon-dark-border text-avalon-text-secondary hover:bg-avalon-dark-lighter transition-colors"
            title="Rules"
          >
            ?
          </button>
          {!over && (
            <button
              type="button"
              onClick={() => setShowRole(true)}
              className="px-3 py-1.5 text-xs rounded-md border border-avalon-dark-border text-avalon-text-secondary hover:bg-avalon-dark-lighter transition-colors"
            >
              <Eye size={16} className="inline" /> Role
            </button>
          )}
        </div>
      </div>

      <EdictTracks board={view.board} />

      {!over && !view.me.alive && (
        <div className="flex items-center gap-2 rounded-lg border border-avalon-dark-border bg-avalon-navy/60 px-3 py-2 text-sm text-avalon-text-secondary">
          <Skull size={16} className="flex-shrink-0" />
          You were {W.executed}. You can watch, but you may not speak, vote or hold office.
        </div>
      )}

      {/* The table, and under it the controls of whoever has to move */}
      <div className="bg-avalon-dark-blue/30 rounded-xl p-4 sm:p-6 border border-avalon-silver/10 space-y-4">
        <UsurperTable
          view={view}
          selectableIds={selectableIds}
          selectedId={selectedId}
          onSelect={setSelectedId}
          showVotes={votesShown}
        />

        {votesShown && election && (
          <p className="text-center text-sm text-avalon-silver/60 animate-pulse">
            {election.passed ? 'The vote passed' : 'The vote failed'}: {ayes} {BALLOT_NAME.aye},{' '}
            {Object.keys(election.ballots).length - ayes} {BALLOT_NAME.nay}
          </p>
        )}

        {over ? (
          <UsurperGameOver view={view} playAgain={playAgain} />
        ) : (
          <ActionPanel view={view} selectedId={selectedId} acting={acting} actionError={actionError} act={act} />
        )}
      </div>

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
