/**
 * The game's seats at the round table (UsurperTable): what each seat shows.
 */

import { describe, it, expect } from 'vitest';
import { tableSeats } from '@/components/usurper/UsurperTable';
import type { UsurperState, UsurperView } from '@/lib/usurper/types';
import { viewFor } from '@/lib/usurper/view';
import { act, deckOf, elect, govern, newGame, voteAll } from './helpers';

function view(state: UsurperState, viewerId: string): UsurperView {
  return viewFor(state, viewerId, { displayNames: {}, connected: {}, abandoned: false });
}

const seat = (seats: ReturnType<typeof tableSeats>, id: string) => seats.find((s) => s.id === id)!;

describe('tableSeats', () => {
  it('crowns the Regent and marks the viewer', () => {
    const v = view(newGame(5), 'p2');
    const seats = tableSeats(v, [], null);

    expect(seats.map((s) => s.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(seat(seats, 'p1').leader).toBe(true);
    expect(seats.filter((s) => s.leader)).toHaveLength(1);
    expect(seat(seats, 'p2').isMe).toBe(true);
  });

  it('lets the Regent pick among the players who may be Steward', () => {
    const v = view(newGame(5), 'p1');
    const seats = tableSeats(v, v.eligible_steward_ids, 'p3');

    expect(seats.filter((s) => s.clickable).map((s) => s.id)).toEqual(['p2', 'p3', 'p4', 'p5']);
    expect(seat(seats, 'p3').state).toBe('picked');
    expect(seat(seats, 'p3').raised).toBe(true);
    expect(seat(seats, 'p1').clickable).toBe(false);
  });

  it('shows the nominee as proposed, and who has voted, but no ballot yet', () => {
    let state = act(newGame(5), 'p1', { type: 'nominate', targetId: 'p3' });
    state = act(state, 'p2', { type: 'vote', ballot: 'nay' });
    const seats = tableSeats(view(state, 'p4'), [], null);

    expect(seat(seats, 'p3').state).toBe('proposed');
    expect(seat(seats, 'p3').token?.title).toBe('Nominee');
    expect(seat(seats, 'p2').hasVoted).toBe(true);
    expect(seat(seats, 'p4').hasVoted).toBe(false);
    expect(seats.every((s) => s.vote === undefined && s.lastVote === undefined)).toBe(true);
  });

  it('gives every seat its ballot once the election is over', () => {
    const nominated = act(newGame(5), 'p1', { type: 'nominate', targetId: 'p3' });
    const state = voteAll(nominated, { p1: 'aye', p2: 'nay', p3: 'aye', p4: 'aye', p5: 'nay' });
    const seats = tableSeats(view(state, 'p4'), [], null);

    expect(seats.map((s) => s.vote)).toEqual(['yes', 'no', 'yes', 'yes', 'no']);
    expect(seats.map((s) => s.lastVote)).toEqual(['yes', 'no', 'yes', 'yes', 'no']);
    expect(seats.every((s) => !s.hasVoted)).toBe(true);
  });

  it('fades the players who are barred from being Steward', () => {
    // p1 and p2 governed: at 7 players both are barred in the next round
    const state = govern(newGame(7, deckOf('loyal')), 'loyal', 'p2');
    expect(state.phase).toBe('nomination');
    const seats = tableSeats(view(state, 'p5'), [], null);

    expect(seats.filter((s) => s.faded).map((s) => s.id)).toEqual(['p1']);
    expect(seat(seats, 'p2').leader).toBe(true);
  });

  it('takes an executed player out of the game', () => {
    // Four Traitor edicts at 5 players: the fourth brings an Execution
    let state = newGame(5, deckOf('traitor'));
    for (let i = 0; i < 4; i++) {
      state = govern(state, 'traitor');
      if (state.phase === 'power' && state.power === 'foresight') {
        state = act(state, state.regentId, { type: 'use_power' });
      }
    }
    expect(state.power).toBe('execution');
    const regent = state.regentId;
    const target = state.seating.find((id) => id !== regent && state.roles[id] === 'loyalist')!;
    state = act(state, regent, { type: 'use_power', targetId: target });

    const seats = tableSeats(view(state, regent), [], null);
    expect(seat(seats, target).out).toBe(true);
    expect(seat(seats, target).faded).toBe(false);
    expect(seats.filter((s) => s.out)).toHaveLength(1);
  });

  it('leaves the offices off the seats when the game is over', () => {
    let state = newGame(5, deckOf('loyal'));
    while (state.phase !== 'game_over') {
      state = govern(state, 'loyal');
    }
    const seats = tableSeats(view(state, 'p1'), [], null);

    expect(seats.some((s) => s.leader || s.state !== 'idle' || s.token)).toBe(false);
  });
});
