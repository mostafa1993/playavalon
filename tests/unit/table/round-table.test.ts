/**
 * The round table both games are played at (RoundTable), and Avalon's seats
 * on it (PlayerSeats).
 */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { PlayerSeats } from '@/components/game/PlayerSeats';
import { RoundTable, TableMessage, type TableSeat } from '@/components/table/RoundTable';
import type { GamePlayer } from '@/types/game';

const seat = (id: string, extra: Partial<TableSeat> = {}): TableSeat => ({
  id,
  name: `Player ${id}`,
  isMe: false,
  state: 'idle',
  ...extra,
});

function table(seats: TableSeat[], showVotes = false): string {
  return renderToStaticMarkup(
    createElement(RoundTable, {
      seats,
      showVotes,
      center: createElement(TableMessage, { line1: 'Round 1', line2: 'Waiting' }),
    })
  );
}

describe('RoundTable', () => {
  it('seats everyone, calls the viewer "You", and says what the centre says', () => {
    const html = table([seat('a', { isMe: true }), seat('b'), seat('c')]);

    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html).toContain('>You<');
    expect(html).toContain('Player b');
    expect(html).not.toContain('Player a');
    expect(html).toContain('Round 1');
  });

  it('lets only a seat that can be chosen be clicked', () => {
    const html = table([seat('a', { clickable: true }), seat('b')]);
    expect(html.match(/disabled=""/g)).toHaveLength(1);
  });

  it('fills the seats with their votes while it shows them, and not a seat that is out', () => {
    const seats = [seat('a', { vote: 'yes' }), seat('b', { vote: 'no' }), seat('c'), seat('d', { out: true })];
    const shown = table(seats, true);

    expect(shown.match(/bg-emerald-600/g)).toHaveLength(1);
    expect(shown.match(/bg-red-600/g)).toHaveLength(1);
    // c cast none: a question mark. d is out: its own look.
    expect(shown.match(/>\?</g)).toHaveLength(1);
    expect(shown).toContain('line-through');

    expect(table(seats, false)).not.toContain('bg-emerald-600');
  });

  it('keeps a small mark of the last vote on a seat', () => {
    const html = table([seat('a', { lastVote: 'no' }), seat('b')]);
    expect(html.match(/bg-red-600/g)).toHaveLength(1);
  });
});

describe('PlayerSeats (Avalon)', () => {
  const players: GamePlayer[] = ['Ann', 'Bo', 'Cy', 'Di', 'Ed'].map((name, i) => ({
    id: `p${i}`,
    display_name: name,
    seat_position: i,
    is_leader: i === 1,
    is_on_team: i === 2,
    has_voted: i === 3,
    is_connected: true,
  }));

  it('crowns the leader, marks the proposed team and the Lady of the Lake, and ticks who voted', () => {
    const html = renderToStaticMarkup(
      createElement(PlayerSeats, { players, currentPlayerId: 'p0', ladyHolderId: 'p4', gamePhase: 'voting', questNumber: 2 })
    );

    expect(html.match(/👑/g)).toHaveLength(1);
    expect(html.match(/bg-emerald-700/g)).toHaveLength(1);
    expect(html).toContain('title="Lady of the Lake"');
    expect(html.match(/title="Has voted"/g)).toHaveLength(1);
    expect(html).toContain('Quest 2');
    expect(html).toContain('Vote on the proposed team');
  });

  it('shows the votes and their count when they are revealed', () => {
    const html = renderToStaticMarkup(
      createElement(PlayerSeats, {
        players,
        currentPlayerId: 'p0',
        voteRevealActive: true,
        voteRevealData: {
          votes: [
            { player_id: 'p0', display_name: 'Ann', vote: 'approve' },
            { player_id: 'p1', display_name: 'Bo', vote: 'reject' },
          ],
          isApproved: false,
          approveCount: 1,
          rejectCount: 4,
        },
      })
    );

    expect(html).toContain('❌');
    expect(html).toContain('1-4');
    expect(html.match(/bg-emerald-600/g)).toHaveLength(1);
    expect(html.match(/bg-red-600/g)).toHaveLength(1);
    expect(html.match(/>\?</g)).toHaveLength(3);
  });
});
