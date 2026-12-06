import { describe, it, expect } from 'vitest';
import {
  RuleError,
  alivePlayers,
  applyAction,
  createGame,
  eligibleStewards,
  powerTargets,
} from '@/lib/usurper/engine';
import type { Edict, UsurperAction, UsurperState } from '@/lib/usurper/types';
import {
  act,
  deckOf,
  elect,
  govern,
  newGame,
  players,
  randomMove,
  reject,
  seededRandom,
  voteAll,
} from './helpers';

/** The rule a move breaks, or null when it is allowed */
function refusal(state: UsurperState, playerId: string, action: UsurperAction): string | null {
  try {
    act(state, playerId, action);
    return null;
  } catch (error) {
    if (error instanceof RuleError) return error.code;
    throw error;
  }
}

/** A game where the nth Traitor edict has just been passed by Regent p1 and Steward p2 */
function afterTraitorEdict(playerCount: number, nth: number): UsurperState {
  const state = newGame(playerCount, deckOf('traitor'));
  state.traitorEnacted = nth - 1;
  return govern(state, 'traitor', 'p2');
}

describe('createGame', () => {
  it('seats everyone, deals the roles and the deck, and opens with a nomination', () => {
    const state = createGame(players(7), seededRandom(3));
    expect([...state.seating].sort()).toEqual(players(7).sort());
    expect(Object.keys(state.roles)).toHaveLength(7);
    expect(state.deck).toHaveLength(17);
    expect(state.phase).toBe('nomination');
    expect(state.regentId).toBe(state.seating[state.rotationSeat]);
    expect(state.round).toBe(1);
  });

  it('refuses a table of the wrong size or a player seated twice', () => {
    expect(() => createGame(players(4), seededRandom())).toThrow();
    expect(() => createGame(players(11), seededRandom())).toThrow();
    expect(() => createGame(['a', 'a', 'b', 'c', 'd'], seededRandom())).toThrow();
  });
});

describe('nomination', () => {
  it('is the Regent’s move, and never of themselves', () => {
    const state = newGame(7);
    expect(refusal(state, 'p2', { type: 'nominate', targetId: 'p3' })).toBe('NOT_REGENT');
    expect(refusal(state, 'p1', { type: 'nominate', targetId: 'p1' })).toBe('STEWARD_BARRED');
    expect(refusal(state, 'p1', { type: 'nominate', targetId: 'nobody' })).toBe('STEWARD_BARRED');

    const next = act(state, 'p1', { type: 'nominate', targetId: 'p3' });
    expect(next.phase).toBe('election');
    expect(next.stewardId).toBe('p3');
  });

  it('bars the last elected Regent and Steward from being Steward', () => {
    const state = govern(newGame(7, deckOf('loyal')), 'loyal', 'p2');
    expect(state.regentId).toBe('p2');
    expect(eligibleStewards(state)).toEqual(['p3', 'p4', 'p5', 'p6', 'p7']);
  });

  it('bars only the last Steward once 5 or fewer are alive', () => {
    const state = govern(newGame(5, deckOf('loyal')), 'loyal', 'p3');
    expect(state.regentId).toBe('p2');
    // p1 was the last Regent and may be Steward; p3, the last Steward, may not
    expect(eligibleStewards(state)).toEqual(['p1', 'p4', 'p5']);
  });

  it('counts the last government that won its vote, not the last pair proposed', () => {
    const state = reject(govern(newGame(7, deckOf('loyal')), 'loyal', 'p2'));
    expect(state.regentId).toBe('p3');
    expect(eligibleStewards(state)).toEqual(['p4', 'p5', 'p6', 'p7']);
  });
});

describe('election', () => {
  it('passes on a majority of Aye', () => {
    const nominated = act(newGame(5), 'p1', { type: 'nominate', targetId: 'p2' });
    const state = voteAll(nominated, { p1: 'aye', p2: 'aye', p3: 'aye', p4: 'nay', p5: 'nay' });
    expect(state.phase).toBe('regent_discard');
    expect(state.lastElection).toMatchObject({ regentId: 'p1', stewardId: 'p2', passed: true });
    expect(state.lastGovernment).toEqual({ regentId: 'p1', stewardId: 'p2' });
  });

  it('fails on a tie', () => {
    const nominated = act(newGame(6), 'p1', { type: 'nominate', targetId: 'p2' });
    const state = voteAll(nominated, {
      p1: 'aye', p2: 'aye', p3: 'aye', p4: 'nay', p5: 'nay', p6: 'nay',
    });
    expect(state.lastElection?.passed).toBe(false);
    expect(state.phase).toBe('nomination');
    expect(state.unrest).toBe(1);
    expect(state.regentId).toBe('p2');
    expect(state.lastGovernment).toBeNull();
  });

  it('waits for every living player, and takes one ballot each', () => {
    let state = act(newGame(5), 'p1', { type: 'nominate', targetId: 'p2' });
    for (const id of ['p1', 'p2', 'p3', 'p4']) {
      state = act(state, id, { type: 'vote', ballot: 'aye' });
    }
    expect(state.phase).toBe('election');
    expect(refusal(state, 'p1', { type: 'vote', ballot: 'nay' })).toBe('ALREADY_VOTED');
    expect(act(state, 'p5', { type: 'vote', ballot: 'nay' }).phase).toBe('regent_discard');
  });

  it('is not open before a nomination', () => {
    expect(refusal(newGame(5), 'p1', { type: 'vote', ballot: 'aye' })).toBe('WRONG_PHASE');
  });
});

describe('unrest', () => {
  it('passes the top edict after three failed governments, with no power', () => {
    // At 9 players the first Traitor edict would give an Inquiry
    let state = newGame(9, deckOf('traitor'));
    state = reject(reject(state));
    expect(state.unrest).toBe(2);
    expect(state.traitorEnacted).toBe(0);

    state = reject(state);
    expect(state.traitorEnacted).toBe(1);
    expect(state.unrest).toBe(0);
    expect(state.deck).toHaveLength(16);
    expect(state.phase).toBe('nomination');
    expect(state.power).toBeNull();
    expect(state.regentId).toBe('p4');
    expect(state.log.at(-1)).toMatchObject({ type: 'enacted', edict: 'traitor', by: 'unrest' });
  });

  it('lifts the term limits', () => {
    let state = govern(newGame(7, deckOf('loyal')), 'loyal', 'p2');
    state = reject(reject(reject(state)));
    expect(state.lastGovernment).toBeNull();
    expect(state.regentId).toBe('p5');
    expect(eligibleStewards(state)).toEqual(['p1', 'p2', 'p3', 'p4', 'p6', 'p7']);
  });

  it('starts again from zero when a government passes an edict', () => {
    let state = reject(reject(newGame(7, deckOf('loyal'))));
    expect(state.unrest).toBe(2);
    state = govern(state, 'loyal');
    expect(state.unrest).toBe(0);
  });

  it('can end the game', () => {
    const state = newGame(7, deckOf('loyal'));
    state.loyalEnacted = 4;
    const over = reject(reject(reject(state)));
    expect(over.phase).toBe('game_over');
    expect(over.winner).toBe('loyalists');
  });
});

describe('the session', () => {
  it('gives the Regent 3 edicts, the Steward 2, and passes 1', () => {
    const deck: Edict[] = ['loyal', 'traitor', 'traitor', ...deckOf('loyal', 14)];
    let state = elect(newGame(7, deck), 'p2');
    expect(state.phase).toBe('regent_discard');
    expect(state.hand).toEqual(['loyal', 'traitor', 'traitor']);
    expect(state.deck).toHaveLength(14);

    expect(refusal(state, 'p2', { type: 'discard', index: 0 })).toBe('NOT_REGENT');
    expect(refusal(state, 'p1', { type: 'discard', index: 3 })).toBe('NOT_IN_HAND');
    expect(refusal(state, 'p1', { type: 'enact', index: 0 })).toBe('WRONG_PHASE');

    state = act(state, 'p1', { type: 'discard', index: 0 });
    expect(state.phase).toBe('steward_enact');
    expect(state.hand).toEqual(['traitor', 'traitor']);
    expect(state.discard).toEqual(['loyal']);

    expect(refusal(state, 'p1', { type: 'enact', index: 0 })).toBe('NOT_STEWARD');
    expect(refusal(state, 'p2', { type: 'enact', index: 2 })).toBe('NOT_IN_HAND');

    state = act(state, 'p2', { type: 'enact', index: 1 });
    expect(state.traitorEnacted).toBe(1);
    expect(state.discard).toEqual(['loyal', 'traitor']);
    expect(state.hand).toEqual([]);
    // No power on the first slot at 7 players: the next round opens
    expect(state.phase).toBe('nomination');
    expect(state.regentId).toBe('p2');
    expect(state.round).toBe(2);
  });

  it('shuffles the discards back in when fewer than 3 edicts are left', () => {
    const state = newGame(7);
    state.deck = ['loyal', 'traitor', 'traitor', 'loyal'];
    state.discard = [...deckOf('traitor', 9), ...deckOf('loyal', 4)];

    const next = govern(state, 'loyal');
    expect(next.loyalEnacted).toBe(1);
    expect(next.deck).toHaveLength(16);
    expect(next.discard).toEqual([]);
    expect(next.deck.filter((e) => e === 'loyal')).toHaveLength(5);
    expect(next.log.some((entry) => entry.type === 'reshuffled')).toBe(true);
  });
});

describe('winning by edicts', () => {
  it('goes to the Loyalists on the 5th Loyal edict', () => {
    const state = newGame(5, deckOf('loyal'));
    state.loyalEnacted = 4;
    const over = govern(state, 'loyal');
    expect(over.phase).toBe('game_over');
    expect(over.winner).toBe('loyalists');
    expect(over.winReason).toBe('loyal_edicts');
  });

  it('goes to the Traitors on the 6th Traitor edict', () => {
    const state = newGame(5, deckOf('traitor'));
    state.traitorEnacted = 5;
    const over = govern(state, 'traitor', 'p2');
    expect(over.phase).toBe('game_over');
    expect(over.winner).toBe('traitors');
    expect(over.winReason).toBe('traitor_edicts');
  });

  it('ends the game: no move is taken afterwards', () => {
    const state = newGame(5, deckOf('loyal'));
    state.loyalEnacted = 4;
    const over = govern(state, 'loyal');
    expect(refusal(over, over.regentId, { type: 'nominate', targetId: 'p3' })).toBe('GAME_OVER');
  });
});

describe('the Usurper as Steward', () => {
  it('wins the game for the Traitors after the 3rd Traitor edict', () => {
    const state = newGame(7);
    state.traitorEnacted = 3;
    const over = elect(state, 'p7');
    expect(over.phase).toBe('game_over');
    expect(over.winner).toBe('traitors');
    expect(over.winReason).toBe('usurper_crowned');
  });

  it('is an ordinary government before that', () => {
    const state = newGame(7);
    state.traitorEnacted = 2;
    const next = elect(state, 'p7');
    expect(next.phase).toBe('regent_discard');
    expect(next.winner).toBeNull();
  });

  it('tells the table that any other Steward elected then is not the Usurper', () => {
    const state = newGame(7);
    state.traitorEnacted = 3;
    const next = elect(state, 'p5');
    expect(next.phase).toBe('regent_discard');
    expect(next.notUsurper).toEqual(['p5']);
    expect(next.log.at(-1)).toEqual({ type: 'not_usurper', round: 1, playerId: 'p5' });
  });
});

describe('powers', () => {
  it('come with the Traitor edicts the track says, at each table size', () => {
    expect(afterTraitorEdict(5, 1).phase).toBe('nomination');
    expect(afterTraitorEdict(5, 2).phase).toBe('nomination');
    expect(afterTraitorEdict(5, 3).power).toBe('foresight');
    expect(afterTraitorEdict(5, 4).power).toBe('execution');
    expect(afterTraitorEdict(5, 5).power).toBe('execution');

    expect(afterTraitorEdict(7, 1).phase).toBe('nomination');
    expect(afterTraitorEdict(7, 2).power).toBe('inquiry');
    expect(afterTraitorEdict(7, 3).power).toBe('appointment');
    expect(afterTraitorEdict(8, 4).power).toBe('execution');

    expect(afterTraitorEdict(9, 1).power).toBe('inquiry');
    expect(afterTraitorEdict(10, 2).power).toBe('inquiry');
    expect(afterTraitorEdict(10, 3).power).toBe('appointment');
  });

  it('never come with a Loyal edict', () => {
    const state = govern(newGame(9, deckOf('loyal')), 'loyal');
    expect(state.phase).toBe('nomination');
    expect(state.power).toBeNull();
  });

  it('hold the game until the Regent uses them', () => {
    const state = afterTraitorEdict(9, 1);
    expect(state.phase).toBe('power');
    expect(state.regentId).toBe('p1');
    expect(refusal(state, 'p2', { type: 'use_power', targetId: 'p3' })).toBe('NOT_REGENT');
    expect(refusal(state, 'p1', { type: 'nominate', targetId: 'p3' })).toBe('WRONG_PHASE');
  });
});

describe('Inquiry', () => {
  it('shows the Regent a player’s allegiance: the Usurper reads as a Traitor', () => {
    const state = afterTraitorEdict(9, 1);
    expect(refusal(state, 'p1', { type: 'use_power', targetId: 'p1' })).toBe('INVALID_TARGET');
    expect(refusal(state, 'p1', { type: 'use_power' })).toBe('INVALID_TARGET');

    const usurper = act(state, 'p1', { type: 'use_power', targetId: 'p9' });
    expect(usurper.inquiries).toEqual([{ regentId: 'p1', targetId: 'p9', allegiance: 'traitor' }]);
    expect(usurper.phase).toBe('nomination');
    expect(usurper.regentId).toBe('p2');

    const traitor = act(state, 'p1', { type: 'use_power', targetId: 'p6' });
    expect(traitor.inquiries[0].allegiance).toBe('traitor');

    const loyalist = act(state, 'p1', { type: 'use_power', targetId: 'p3' });
    expect(loyalist.inquiries[0].allegiance).toBe('loyal');
  });

  it('never looks at the same player twice', () => {
    let state = act(afterTraitorEdict(9, 1), 'p1', { type: 'use_power', targetId: 'p3' });
    state = govern(state, 'traitor', 'p4');
    expect(state.power).toBe('inquiry');
    expect(state.regentId).toBe('p2');
    expect(powerTargets(state)).toEqual(['p1', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9']);
    expect(refusal(state, 'p2', { type: 'use_power', targetId: 'p3' })).toBe('INVALID_TARGET');
  });
});

describe('Appointment', () => {
  it('makes the named player the next Regent, then the rotation resumes', () => {
    let state = afterTraitorEdict(7, 3);
    expect(state.regentId).toBe('p1');
    expect(refusal(state, 'p1', { type: 'use_power', targetId: 'p1' })).toBe('INVALID_TARGET');

    state = act(state, 'p1', { type: 'use_power', targetId: 'p5' });
    expect(state.phase).toBe('nomination');
    expect(state.regentId).toBe('p5');

    // After the appointed Regent's round, the player to the left of p1 is next
    state = reject(state);
    expect(state.regentId).toBe('p2');
    state = reject(state);
    expect(state.regentId).toBe('p3');
  });

  it('may name a player barred from being Steward', () => {
    const state = act(afterTraitorEdict(7, 3), 'p1', { type: 'use_power', targetId: 'p2' });
    expect(state.regentId).toBe('p2');
  });

  it('gives the next player in line two rounds running', () => {
    let state = act(afterTraitorEdict(7, 3), 'p1', { type: 'use_power', targetId: 'p2' });
    expect(state.regentId).toBe('p2');
    state = reject(state);
    expect(state.regentId).toBe('p2');
    state = reject(state);
    expect(state.regentId).toBe('p3');
  });
});

describe('Foresight', () => {
  it('needs no target and leaves the deck as it was', () => {
    const state = afterTraitorEdict(5, 3);
    const next = act(state, 'p1', { type: 'use_power' });
    expect(next.deck).toEqual(state.deck);
    expect(next.phase).toBe('nomination');
    expect(next.regentId).toBe('p2');
  });
});

describe('Execution', () => {
  it('takes a player out of the game', () => {
    let state = afterTraitorEdict(5, 4);
    expect(refusal(state, 'p1', { type: 'use_power', targetId: 'p1' })).toBe('INVALID_TARGET');

    state = act(state, 'p1', { type: 'use_power', targetId: 'p3' });
    expect(state.dead).toEqual(['p3']);
    expect(alivePlayers(state)).toEqual(['p1', 'p2', 'p4', 'p5']);
    // The game went on, so p3 was not the Usurper (p2 was cleared as Steward)
    expect(state.notUsurper).toEqual(['p2', 'p3']);
    expect(state.phase).toBe('nomination');
    expect(state.regentId).toBe('p2');
    expect(eligibleStewards(state)).not.toContain('p3');

    state = act(state, 'p2', { type: 'nominate', targetId: 'p4' });
    expect(refusal(state, 'p3', { type: 'vote', ballot: 'aye' })).toBe('EXECUTED');

    // Four ballots settle it
    state = voteAll(state, 'nay');
    expect(state.lastElection?.passed).toBe(false);
    expect(Object.keys(state.lastElection?.ballots ?? {})).toHaveLength(4);
  });

  it('skips the dead when the regency moves on', () => {
    const state = act(afterTraitorEdict(5, 4), 'p1', { type: 'use_power', targetId: 'p2' });
    expect(state.regentId).toBe('p3');
  });

  it('wins the game for the Loyalists when it is the Usurper', () => {
    const over = act(afterTraitorEdict(5, 4), 'p1', { type: 'use_power', targetId: 'p5' });
    expect(over.phase).toBe('game_over');
    expect(over.winner).toBe('loyalists');
    expect(over.winReason).toBe('usurper_executed');
  });
});

describe('veto', () => {
  /** Regent p1 has handed 2 edicts to Steward p2, with this many Traitor edicts passed */
  function session(traitorEnacted: number, deck: Edict[] = deckOf('traitor')): UsurperState {
    const state = newGame(7, deck);
    state.traitorEnacted = traitorEnacted;
    return act(elect(state, 'p2'), 'p1', { type: 'discard', index: 0 });
  }

  it('is not possible before the 5th Traitor edict', () => {
    expect(refusal(session(4), 'p2', { type: 'ask_veto' })).toBe('VETO_NOT_ALLOWED');
  });

  it('is the Steward’s to ask and the Regent’s to answer', () => {
    const state = session(5);
    expect(refusal(state, 'p1', { type: 'ask_veto' })).toBe('NOT_STEWARD');

    const asked = act(state, 'p2', { type: 'ask_veto' });
    expect(asked.phase).toBe('veto');
    expect(refusal(asked, 'p2', { type: 'answer_veto', accept: true })).toBe('NOT_REGENT');
    expect(refusal(asked, 'p2', { type: 'enact', index: 0 })).toBe('WRONG_PHASE');
  });

  it('throws both edicts away when accepted, and counts as a failed government', () => {
    const asked = act(session(5), 'p2', { type: 'ask_veto' });
    const next = act(asked, 'p1', { type: 'answer_veto', accept: true });
    expect(next.traitorEnacted).toBe(5);
    expect(next.discard).toHaveLength(3);
    expect(next.unrest).toBe(1);
    expect(next.phase).toBe('nomination');
    expect(next.regentId).toBe('p2');
  });

  it('leaves the Steward to pass an edict when refused, with no second request', () => {
    const asked = act(session(5), 'p2', { type: 'ask_veto' });
    const refused = act(asked, 'p1', { type: 'answer_veto', accept: false });
    expect(refused.phase).toBe('steward_enact');
    expect(refused.vetoRefused).toBe(true);
    expect(refusal(refused, 'p2', { type: 'ask_veto' })).toBe('VETO_NOT_ALLOWED');

    const over = act(refused, 'p2', { type: 'enact', index: 0 });
    expect(over.traitorEnacted).toBe(6);
    expect(over.winner).toBe('traitors');
  });

  it('can be the third failure in a row, which passes the top edict', () => {
    const deck: Edict[] = ['traitor', 'traitor', 'traitor', 'loyal', ...deckOf('traitor', 13)];
    const state = session(5, deck);
    state.unrest = 2;
    const next = act(act(state, 'p2', { type: 'ask_veto' }), 'p1', {
      type: 'answer_veto',
      accept: true,
    });
    expect(next.loyalEnacted).toBe(1);
    expect(next.unrest).toBe(0);
    expect(next.lastGovernment).toBeNull();
    expect(next.phase).toBe('nomination');
  });
});

describe('applyAction', () => {
  it('leaves the state it was given untouched', () => {
    const state = newGame(7);
    const before = structuredClone(state);
    act(state, 'p1', { type: 'nominate', targetId: 'p2' });
    expect(state).toEqual(before);
  });

  it('takes moves only from players of the game', () => {
    expect(refusal(newGame(5), 'stranger', { type: 'nominate', targetId: 'p2' })).toBe('NOT_IN_GAME');
  });
});

describe('whole games of random legal moves', () => {
  it('always reach an end, and never lose or gain an edict', () => {
    const reasons = new Set<string>();

    for (let game = 0; game < 120; game++) {
      const pick = seededRandom(game + 1);
      let state = createGame(players(5 + (game % 6)), pick);

      let moves = 0;
      while (state.phase !== 'game_over') {
        if (state.phase === 'nomination') {
          expect(state.deck.length).toBeGreaterThanOrEqual(3);
          expect(eligibleStewards(state).length).toBeGreaterThan(0);
        }
        const [playerId, action] = randomMove(state, pick);
        state = applyAction(state, playerId, action, pick);

        const edicts =
          state.deck.length + state.discard.length + state.hand.length +
          state.loyalEnacted + state.traitorEnacted;
        expect(edicts).toBe(17);
        expect(state.unrest).toBeLessThan(3);
        expect(state.dead).not.toContain(state.regentId);
        expect(++moves).toBeLessThan(2000);
      }

      expect(state.winner).not.toBeNull();
      reasons.add(state.winReason as string);
    }

    // Every way of winning turned up
    expect([...reasons].sort()).toEqual([
      'loyal_edicts',
      'traitor_edicts',
      'usurper_crowned',
      'usurper_executed',
    ]);
  });
});
