import { describe, it, expect } from 'vitest';
import { knownRoles, viewFor, type ViewContext } from '@/lib/usurper/view';
import type { Edict, UsurperState, UsurperView } from '@/lib/usurper/types';
import { act, deckOf, elect, govern, newGame } from './helpers';

const context: ViewContext = { displayNames: {}, connected: {}, abandoned: false };

function view(state: UsurperState, viewerId: string): UsurperView {
  return viewFor(state, viewerId, context);
}

/** The roles a view shows, by player */
function shownRoles(v: UsurperView): Record<string, string> {
  return Object.fromEntries(v.players.filter((p) => p.role).map((p) => [p.id, p.role as string]));
}

describe('knownRoles', () => {
  it('shows a Loyalist only their own role', () => {
    expect(knownRoles(newGame(7), 'p1')).toEqual({ p1: 'loyalist' });
  });

  it('shows a Traitor the other Traitors and the Usurper', () => {
    expect(knownRoles(newGame(7), 'p5')).toEqual({ p5: 'traitor', p6: 'traitor', p7: 'usurper' });
  });

  it('shows the Usurper the Traitor at 5 and 6 players', () => {
    expect(knownRoles(newGame(5), 'p5')).toEqual({ p4: 'traitor', p5: 'usurper' });
    expect(knownRoles(newGame(6), 'p6')).toEqual({ p5: 'traitor', p6: 'usurper' });
  });

  it('shows the Usurper nobody from 7 players', () => {
    expect(knownRoles(newGame(7), 'p7')).toEqual({ p7: 'usurper' });
    expect(knownRoles(newGame(10), 'p10')).toEqual({ p10: 'usurper' });
  });
});

describe('viewFor', () => {
  it('carries no secret a player may not know', () => {
    const state = elect(newGame(7), 'p2');
    const loyalist = view(state, 'p3');

    expect(shownRoles(loyalist)).toEqual({ p3: 'loyalist' });
    expect(loyalist.hand).toBeNull();
    expect(loyalist.foresight).toBeNull();
    expect(loyalist.my_inquiries).toEqual([]);
    // Only counts of the deck and the discards leave the server
    expect(loyalist.board.deck_count).toBe(14);
    expect(JSON.stringify(loyalist)).not.toContain('"deck"');
    expect(JSON.stringify(loyalist)).not.toContain('"roles"');
  });

  it('refuses someone who is not in the game', () => {
    expect(() => view(newGame(5), 'stranger')).toThrow();
  });

  it('seats the players in order and marks the offices', () => {
    const state = act(newGame(5), 'p1', { type: 'nominate', targetId: 'p3' });
    const v = viewFor(state, 'p2', {
      displayNames: { p1: 'Ada', p3: 'Cy' },
      connected: { p1: true },
      abandoned: false,
    });
    expect(v.players.map((p) => p.seat)).toEqual([1, 2, 3, 4, 5]);
    expect(v.players[0]).toMatchObject({ display_name: 'Ada', is_regent: true, is_connected: true });
    expect(v.players[2]).toMatchObject({ display_name: 'Cy', is_steward: true, is_connected: false });
    expect(v.players[1].display_name).toBe('Unknown');
    expect(v.regent_id).toBe('p1');
    expect(v.steward_id).toBe('p3');
  });

  it('lists who may be Steward only while the Regent is choosing', () => {
    const state = newGame(5);
    expect(view(state, 'p1').eligible_steward_ids).toEqual(['p2', 'p3', 'p4', 'p5']);
    const nominated = act(state, 'p1', { type: 'nominate', targetId: 'p2' });
    expect(view(nominated, 'p1').eligible_steward_ids).toEqual([]);
  });

  it('keeps ballots secret until the vote is settled', () => {
    let state = act(newGame(5), 'p1', { type: 'nominate', targetId: 'p2' });
    state = act(state, 'p1', { type: 'vote', ballot: 'nay' });
    state = act(state, 'p2', { type: 'vote', ballot: 'aye' });

    const voter = view(state, 'p1');
    expect(voter.my_ballot).toBe('nay');
    expect(voter.ballots_cast).toBe(2);
    expect(voter.ballots_needed).toBe(5);
    expect(voter.players.filter((p) => p.has_voted).map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(voter.last_election).toBeNull();

    const other = view(state, 'p3');
    expect(other.my_ballot).toBeNull();
    expect(JSON.stringify(other)).not.toContain('"nay"');

    for (const id of ['p3', 'p4', 'p5']) {
      state = act(state, id, { type: 'vote', ballot: 'aye' });
    }
    expect(view(state, 'p3').last_election).toMatchObject({
      passed: true,
      ballots: { p1: 'nay', p2: 'aye', p3: 'aye', p4: 'aye', p5: 'aye' },
    });
  });

  it('shows the edicts in hand to whoever holds them, and nobody else', () => {
    const deck: Edict[] = ['loyal', 'traitor', 'traitor', ...deckOf('loyal', 14)];
    let state = elect(newGame(7, deck), 'p2');
    expect(view(state, 'p1').hand).toEqual(['loyal', 'traitor', 'traitor']);
    expect(view(state, 'p2').hand).toBeNull();
    expect(view(state, 'p3').hand).toBeNull();

    state = act(state, 'p1', { type: 'discard', index: 0 });
    expect(view(state, 'p1').hand).toBeNull();
    expect(view(state, 'p2').hand).toEqual(['traitor', 'traitor']);
    expect(view(state, 'p3').hand).toBeNull();
  });

  it('offers the veto to the Steward only once it is unlocked', () => {
    const early = act(elect(newGame(7, deckOf('traitor')), 'p2'), 'p1', { type: 'discard', index: 0 });
    expect(view(early, 'p2').can_ask_veto).toBe(false);
    expect(view(early, 'p2').board.veto_unlocked).toBe(false);

    const start = newGame(7, deckOf('traitor'));
    start.traitorEnacted = 5;
    const late = act(elect(start, 'p2'), 'p1', { type: 'discard', index: 0 });
    expect(view(late, 'p2').can_ask_veto).toBe(true);
    expect(view(late, 'p1').can_ask_veto).toBe(false);
    expect(view(late, 'p2').board.veto_unlocked).toBe(true);

    // While the Regent answers, both of them see the two edicts
    const asked = act(late, 'p2', { type: 'ask_veto' });
    expect(view(asked, 'p1').hand).toEqual(['traitor', 'traitor']);
    expect(view(asked, 'p2').hand).toEqual(['traitor', 'traitor']);
    expect(view(asked, 'p3').hand).toBeNull();
  });

  it('shows the top 3 of the deck to the Regent using Foresight', () => {
    const start = newGame(5, [...deckOf('traitor', 3), 'loyal', 'traitor', 'loyal', ...deckOf('traitor', 11)]);
    start.traitorEnacted = 2;
    const state = govern(start, 'traitor', 'p2');
    expect(state.power).toBe('foresight');
    expect(view(state, 'p1').foresight).toEqual(['loyal', 'traitor', 'loyal']);
    expect(view(state, 'p2').foresight).toBeNull();
    expect(view(state, 'p1').power_target_ids).toEqual([]);
  });

  it('shows an Inquiry’s result to the Regent who made it, and to nobody else', () => {
    const start = newGame(9, deckOf('traitor'));
    let state = govern(start, 'traitor', 'p2');
    expect(view(state, 'p1').power).toBe('inquiry');
    expect(view(state, 'p1').power_target_ids).toHaveLength(8);

    state = act(state, 'p1', { type: 'use_power', targetId: 'p9' });
    expect(view(state, 'p1').my_inquiries).toEqual([{ target_id: 'p9', allegiance: 'traitor' }]);
    expect(view(state, 'p2').my_inquiries).toEqual([]);
    // Everyone sees that p9 was looked at
    expect(view(state, 'p2').players[8].inquired).toBe(true);
    // The Inquiry tells the Regent an allegiance, never who the Usurper is
    expect(shownRoles(view(state, 'p1'))).toEqual({ p1: 'loyalist' });
  });

  it('reveals every role once the game is over', () => {
    const state = newGame(5, deckOf('loyal'));
    state.loyalEnacted = 4;
    const over = view(govern(state, 'loyal'), 'p1');
    expect(over.phase).toBe('game_over');
    expect(over.winner).toBe('loyalists');
    expect(over.win_reason).toBe('loyal_edicts');
    expect(shownRoles(over)).toEqual({
      p1: 'loyalist', p2: 'loyalist', p3: 'loyalist', p4: 'traitor', p5: 'usurper',
    });
  });

  it('ends an abandoned game with no winner', () => {
    const state = elect(newGame(5), 'p2');
    const v = viewFor(state, 'p3', { ...context, abandoned: true });
    expect(v.phase).toBe('game_over');
    expect(v.winner).toBeNull();
    expect(v.win_reason).toBe('abandoned');
    expect(v.hand).toBeNull();
    expect(Object.keys(shownRoles(v))).toHaveLength(5);
  });
});
