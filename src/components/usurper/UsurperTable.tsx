'use client';

import { RoundTable, TableMessage, TableVoteResult, type TableSeat } from '@/components/table/RoundTable';
import { W } from '@/lib/usurper/names';
import { ROLE_TEXT, describeTable } from '@/lib/usurper/text';
import type { Ballot, UsurperView, UsurperViewPlayer } from '@/lib/usurper/types';

interface UsurperTableProps {
  view: UsurperView;
  /** Players that can be picked right now, for a nomination or a power */
  selectableIds: string[];
  selectedId: string | null;
  onSelect: (playerId: string) => void;
  /** The last election's ballots fill the seats (for a moment after the vote) */
  showVotes: boolean;
}

const toVote = (ballot: Ballot | undefined) => (ballot === 'aye' ? 'yes' : ballot === 'nay' ? 'no' : undefined);

/** What is known about a player, under their name */
function SeatNote({ view, player }: { view: UsurperView; player: UsurperViewPlayer }) {
  const over = view.phase === 'game_over';
  const isMe = player.id === view.me.id;
  const role = (!isMe || over) && player.role ? player.role : null;
  const termLimited =
    view.phase === 'nomination' &&
    player.alive &&
    !player.is_regent &&
    !view.eligible_steward_ids.includes(player.id);

  if (!role && !termLimited && !(player.not_usurper && !over)) return null;

  return (
    <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold leading-tight">
      {role && (
        <span className={role === 'loyalist' ? 'text-good-light' : 'text-evil-light'}>
          {ROLE_TEXT[role].name}
        </span>
      )}
      {player.not_usurper && !over && <span title={`Not the ${W.usurper}`}>🛡️</span>}
      {termLimited && (
        <span
          className="font-normal text-slate-400"
          title={`Was in the last elected government, so can't be ${W.steward} this round`}
        >
          term limit
        </span>
      )}
    </span>
  );
}

/** Each player as a seat at the table */
export function tableSeats(
  view: UsurperView,
  selectableIds: string[],
  selectedId: string | null
): TableSeat[] {
  const over = view.phase === 'game_over';
  const inElection = view.phase === 'election';
  const picking = selectableIds.length > 0;
  const ballots = view.last_election?.ballots;

  return view.players.map((player) => {
    const isMe = player.id === view.me.id;
    const picked = selectedId === player.id;
    const termLimited =
      view.phase === 'nomination' &&
      player.alive &&
      !player.is_regent &&
      !view.eligible_steward_ids.includes(player.id);

    return {
      id: player.id,
      name: player.display_name,
      isMe,
      state: picked ? 'picked' : player.is_steward && !over ? 'proposed' : 'idle',
      leader: player.is_regent && !over,
      raised: picked,
      faded: player.alive && !isMe && (termLimited || (picking && !selectableIds.includes(player.id))),
      clickable: selectableIds.includes(player.id),
      disconnected: player.alive && !player.is_connected && !isMe && !over,
      hasVoted: inElection && player.alive && player.has_voted,
      vote: toVote(ballots?.[player.id]),
      // The last election's ballot stays on the seat until the next vote
      lastVote: inElection || over ? undefined : toVote(ballots?.[player.id]),
      token:
        player.is_steward && !over
          ? { icon: '📜', title: inElection ? 'Nominee' : W.steward }
          : !player.alive
            ? { icon: '💀', title: `Was ${W.executed}` }
            : undefined,
      out: !player.alive,
      note: <SeatNote view={view} player={player} />,
    };
  });
}

/**
 * The game's players around the round table (RoundTable, shared with Avalon):
 * the crown is the Regent's, the scroll the Steward's or the nominee's.
 */
export function UsurperTable({ view, selectableIds, selectedId, onSelect, showVotes }: UsurperTableProps) {
  const name = (id: string) => view.players.find((p) => p.id === id)?.display_name ?? 'Someone';
  const election = view.last_election;
  const shown = showVotes && election !== null;
  const lines = describeTable(view, name);

  let center = <TableMessage line1={lines.line1} line2={lines.line2} />;
  if (shown && election) {
    const ballots = Object.values(election.ballots);
    const ayes = ballots.filter((ballot) => ballot === 'aye').length;
    center = <TableVoteResult passed={election.passed} yes={ayes} no={ballots.length - ayes} />;
  }

  return (
    // Room below for the names and notes of the seats at the bottom
    <div className="pb-8">
      <RoundTable
        seats={tableSeats(view, selectableIds, selectedId)}
        showVotes={shown}
        onSeatClick={onSelect}
        center={center}
      />
    </div>
  );
}
