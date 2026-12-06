/**
 * Usurper: the rules.
 *
 * createGame deals a new game; applyAction returns the game after one player's
 * move, or throws a RuleError when the move isn't allowed. Both are pure: the
 * state passed in is never changed, and all chance comes from randomInt.
 */

import {
  LOYAL_EDICTS_TO_WIN,
  SMALL_TABLE,
  TRAITOR_EDICTS_TO_WIN,
  UNREST_LIMIT,
  USURPER_CROWN_THRESHOLD,
  VETO_THRESHOLD,
  dealRoles,
  isValidPlayerCount,
  newDeck,
  powerForTraitorEdict,
  shuffle,
} from './setup';
import type {
  Edict,
  RandomInt,
  UsurperAction,
  UsurperState,
  UsurperTeam,
  UsurperWinReason,
} from './types';

/** Why a move was refused. What the player is told is in text.ts (RULE_ERROR_TEXT). */
export type RuleErrorCode =
  | 'GAME_OVER'
  | 'NOT_IN_GAME'
  | 'EXECUTED'
  | 'WRONG_PHASE'
  | 'NOT_REGENT'
  | 'NOT_STEWARD'
  | 'STEWARD_BARRED'
  | 'INVALID_TARGET'
  | 'NOT_IN_HAND'
  | 'INVALID_BALLOT'
  | 'ALREADY_VOTED'
  | 'VETO_NOT_ALLOWED'
  | 'INVALID_VETO_ANSWER'
  | 'UNKNOWN_MOVE';

export class RuleError extends Error {
  constructor(public code: RuleErrorCode) {
    super(code);
    this.name = 'RuleError';
  }
}

// ============================================
// A new game
// ============================================

export function createGame(playerIds: string[], randomInt: RandomInt): UsurperState {
  if (!isValidPlayerCount(playerIds.length)) {
    throw new Error(`Usurper can't start with ${playerIds.length} players`);
  }
  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error('A player is seated twice');
  }

  const seating = shuffle(playerIds, randomInt);
  const rotationSeat = randomInt(seating.length);

  return {
    seating,
    roles: dealRoles(seating, randomInt),
    dead: [],
    deck: newDeck(randomInt),
    discard: [],
    loyalEnacted: 0,
    traitorEnacted: 0,
    unrest: 0,
    round: 1,
    phase: 'nomination',
    rotationSeat,
    regentId: seating[rotationSeat],
    stewardId: null,
    ballots: {},
    lastGovernment: null,
    hand: [],
    vetoRefused: false,
    power: null,
    inquiries: [],
    notUsurper: [],
    lastElection: null,
    log: [],
    winner: null,
    winReason: null,
  };
}

// ============================================
// Reading the state
// ============================================

export function alivePlayers(state: UsurperState): string[] {
  return state.seating.filter((id) => !state.dead.includes(id));
}

/**
 * Who the Regent may name as Steward. The last elected Steward is barred, and
 * so is the last elected Regent unless 5 or fewer players are alive. Nobody is
 * barred after unrest passed an edict.
 */
export function eligibleStewards(state: UsurperState): string[] {
  const alive = alivePlayers(state);
  const barred = new Set<string>([state.regentId]);
  if (state.lastGovernment) {
    barred.add(state.lastGovernment.stewardId);
    if (alive.length > SMALL_TABLE) {
      barred.add(state.lastGovernment.regentId);
    }
  }
  return alive.filter((id) => !barred.has(id));
}

/** Who the Regent may name for the waiting power; nobody for Foresight */
export function powerTargets(state: UsurperState): string[] {
  if (state.phase !== 'power' || !state.power || state.power === 'foresight') {
    return [];
  }
  const others = alivePlayers(state).filter((id) => id !== state.regentId);
  if (state.power === 'inquiry') {
    const seen = new Set(state.inquiries.map((i) => i.targetId));
    return others.filter((id) => !seen.has(id));
  }
  return others;
}

export function canAskVeto(state: UsurperState): boolean {
  return (
    state.phase === 'steward_enact' &&
    state.traitorEnacted >= VETO_THRESHOLD &&
    !state.vetoRefused
  );
}

// ============================================
// Steps shared by several moves
// ============================================

function endGame(state: UsurperState, winner: UsurperTeam, reason: UsurperWinReason): void {
  state.winner = winner;
  state.winReason = reason;
  state.phase = 'game_over';
  state.power = null;
  state.hand = [];
  state.ballots = {};
  state.log.push({ type: 'game_over', round: state.round, winner, reason });
}

/** The next living player's seat, clockwise from a seat */
function nextAliveSeat(state: UsurperState, fromSeat: number): number {
  const count = state.seating.length;
  for (let step = 1; step <= count; step++) {
    const seat = (fromSeat + step) % count;
    if (!state.dead.includes(state.seating[seat])) return seat;
  }
  throw new Error('Nobody is alive');
}

/**
 * Open the next round. The regency moves one living player clockwise, unless
 * the last Regent appointed their successor: then the rotation stays where it
 * was, and resumes from there after the appointed Regent's round.
 */
function nextRound(state: UsurperState, appointedRegentId?: string): void {
  if (appointedRegentId) {
    state.regentId = appointedRegentId;
  } else {
    state.rotationSeat = nextAliveSeat(state, state.rotationSeat);
    state.regentId = state.seating[state.rotationSeat];
  }
  state.stewardId = null;
  state.ballots = {};
  state.hand = [];
  state.vetoRefused = false;
  state.power = null;
  state.phase = 'nomination';
  state.round += 1;
}

/** With fewer than 3 edicts left to draw, the discards are shuffled back in */
function refillDeck(state: UsurperState, randomInt: RandomInt): void {
  if (state.deck.length >= 3) return;
  state.deck = shuffle([...state.deck, ...state.discard], randomInt);
  state.discard = [];
  state.log.push({ type: 'reshuffled', round: state.round });
}

/** Put an edict on its track. True when that ended the game. */
function enact(state: UsurperState, edict: Edict, by: 'government' | 'unrest'): boolean {
  if (edict === 'loyal') {
    state.loyalEnacted += 1;
  } else {
    state.traitorEnacted += 1;
  }
  state.unrest = 0;
  state.log.push({
    type: 'enacted',
    round: state.round,
    edict,
    by,
    regentId: by === 'government' ? state.regentId : null,
    stewardId: by === 'government' ? state.stewardId : null,
  });

  if (state.loyalEnacted >= LOYAL_EDICTS_TO_WIN) {
    endGame(state, 'loyalists', 'loyal_edicts');
    return true;
  }
  if (state.traitorEnacted >= TRAITOR_EDICTS_TO_WIN) {
    endGame(state, 'traitors', 'traitor_edicts');
    return true;
  }
  return false;
}

/**
 * A government that passed nothing: a lost vote or an accepted veto. The third
 * in a row passes the top edict of the deck, with no power, and lifts the term
 * limits.
 */
function governmentFailed(state: UsurperState, randomInt: RandomInt): void {
  state.unrest += 1;
  if (state.unrest >= UNREST_LIMIT) {
    const edict = state.deck.shift();
    if (!edict) throw new Error('The deck is empty');
    state.lastGovernment = null;
    if (enact(state, edict, 'unrest')) return;
    refillDeck(state, randomInt);
  }
  nextRound(state);
}

function markNotUsurper(state: UsurperState, playerId: string): void {
  if (!state.notUsurper.includes(playerId)) {
    state.notUsurper.push(playerId);
  }
}

function resolveElection(state: UsurperState, randomInt: RandomInt): void {
  const regentId = state.regentId;
  const stewardId = state.stewardId;
  if (!stewardId) throw new Error('An election without a nominee');

  const voters = alivePlayers(state);
  const ayes = voters.filter((id) => state.ballots[id] === 'aye').length;
  // A tie fails
  const passed = ayes * 2 > voters.length;

  const result = { regentId, stewardId, ballots: { ...state.ballots }, passed };
  state.lastElection = result;
  state.log.push({ type: 'election', round: state.round, ...result });
  state.ballots = {};

  if (!passed) {
    governmentFailed(state, randomInt);
    return;
  }

  state.lastGovernment = { regentId, stewardId };

  if (state.traitorEnacted >= USURPER_CROWN_THRESHOLD) {
    if (state.roles[stewardId] === 'usurper') {
      endGame(state, 'traitors', 'usurper_crowned');
      return;
    }
    if (!state.notUsurper.includes(stewardId)) {
      markNotUsurper(state, stewardId);
      state.log.push({ type: 'not_usurper', round: state.round, playerId: stewardId });
    }
  }

  state.hand = state.deck.splice(0, 3);
  state.phase = 'regent_discard';
}

// ============================================
// One move
// ============================================

function requirePhase(state: UsurperState, ...phases: UsurperState['phase'][]): void {
  if (!phases.includes(state.phase)) {
    throw new RuleError('WRONG_PHASE');
  }
}

function requireRegent(state: UsurperState, playerId: string): void {
  if (state.regentId !== playerId) {
    throw new RuleError('NOT_REGENT');
  }
}

function requireSteward(state: UsurperState, playerId: string): void {
  if (state.stewardId !== playerId) {
    throw new RuleError('NOT_STEWARD');
  }
}

function requireIndex(index: unknown, handSize: number): asserts index is number {
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= handSize) {
    throw new RuleError('NOT_IN_HAND');
  }
}

export function applyAction(
  current: UsurperState,
  playerId: string,
  action: UsurperAction,
  randomInt: RandomInt
): UsurperState {
  if (current.phase === 'game_over') {
    throw new RuleError('GAME_OVER');
  }
  if (!current.seating.includes(playerId)) {
    throw new RuleError('NOT_IN_GAME');
  }
  if (current.dead.includes(playerId)) {
    throw new RuleError('EXECUTED');
  }

  const state = structuredClone(current);

  switch (action.type) {
    case 'nominate': {
      requirePhase(state, 'nomination');
      requireRegent(state, playerId);
      if (!eligibleStewards(state).includes(action.targetId)) {
        throw new RuleError('STEWARD_BARRED');
      }
      state.stewardId = action.targetId;
      state.ballots = {};
      state.phase = 'election';
      state.log.push({
        type: 'nominated',
        round: state.round,
        regentId: state.regentId,
        stewardId: action.targetId,
      });
      return state;
    }

    case 'vote': {
      requirePhase(state, 'election');
      if (action.ballot !== 'aye' && action.ballot !== 'nay') {
        throw new RuleError('INVALID_BALLOT');
      }
      if (state.ballots[playerId]) {
        throw new RuleError('ALREADY_VOTED');
      }
      state.ballots[playerId] = action.ballot;
      if (alivePlayers(state).every((id) => state.ballots[id])) {
        resolveElection(state, randomInt);
      }
      return state;
    }

    case 'discard': {
      requirePhase(state, 'regent_discard');
      requireRegent(state, playerId);
      requireIndex(action.index, state.hand.length);
      const [thrown] = state.hand.splice(action.index, 1);
      state.discard.push(thrown);
      state.phase = 'steward_enact';
      return state;
    }

    case 'enact': {
      requirePhase(state, 'steward_enact');
      requireSteward(state, playerId);
      requireIndex(action.index, state.hand.length);
      const [edict] = state.hand.splice(action.index, 1);
      state.discard.push(...state.hand);
      state.hand = [];

      if (enact(state, edict, 'government')) return state;
      refillDeck(state, randomInt);

      const power =
        edict === 'traitor'
          ? powerForTraitorEdict(state.seating.length, state.traitorEnacted)
          : null;
      if (power) {
        state.power = power;
        state.phase = 'power';
      } else {
        nextRound(state);
      }
      return state;
    }

    case 'ask_veto': {
      requirePhase(state, 'steward_enact');
      requireSteward(state, playerId);
      if (!canAskVeto(state)) {
        throw new RuleError('VETO_NOT_ALLOWED');
      }
      state.phase = 'veto';
      state.log.push({ type: 'veto_asked', round: state.round, stewardId: playerId });
      return state;
    }

    case 'answer_veto': {
      requirePhase(state, 'veto');
      requireRegent(state, playerId);
      if (typeof action.accept !== 'boolean') {
        throw new RuleError('INVALID_VETO_ANSWER');
      }
      if (!action.accept) {
        state.vetoRefused = true;
        state.phase = 'steward_enact';
        state.log.push({ type: 'veto_refused', round: state.round, regentId: playerId });
        return state;
      }
      state.discard.push(...state.hand);
      state.hand = [];
      state.log.push({
        type: 'vetoed',
        round: state.round,
        regentId: state.regentId,
        stewardId: state.stewardId as string,
      });
      refillDeck(state, randomInt);
      governmentFailed(state, randomInt);
      return state;
    }

    case 'use_power': {
      requirePhase(state, 'power');
      requireRegent(state, playerId);
      const power = state.power;
      if (!power) throw new Error('The power phase without a power');

      if (power === 'foresight') {
        state.log.push({ type: 'foresight', round: state.round, regentId: playerId });
        nextRound(state);
        return state;
      }

      const targetId = action.targetId;
      if (!targetId || !powerTargets(state).includes(targetId)) {
        throw new RuleError('INVALID_TARGET');
      }

      if (power === 'inquiry') {
        state.inquiries.push({
          regentId: playerId,
          targetId,
          allegiance: state.roles[targetId] === 'loyalist' ? 'loyal' : 'traitor',
        });
        state.log.push({ type: 'inquiry', round: state.round, regentId: playerId, targetId });
        nextRound(state);
        return state;
      }

      if (power === 'appointment') {
        state.log.push({ type: 'appointment', round: state.round, regentId: playerId, targetId });
        nextRound(state, targetId);
        return state;
      }

      // Execution
      state.dead.push(targetId);
      state.log.push({ type: 'execution', round: state.round, regentId: playerId, targetId });
      if (state.roles[targetId] === 'usurper') {
        endGame(state, 'loyalists', 'usurper_executed');
        return state;
      }
      // The game goes on, so the table knows this was not the Usurper
      markNotUsurper(state, targetId);
      nextRound(state);
      return state;
    }

    default: {
      throw new RuleError('UNKNOWN_MOVE');
    }
  }
}
