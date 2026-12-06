import {
  alivePlayers,
  applyAction,
  createGame,
  eligibleStewards,
  powerTargets,
} from '@/lib/usurper/engine';
import type {
  Ballot,
  Edict,
  RandomInt,
  UsurperAction,
  UsurperRole,
  UsurperState,
} from '@/lib/usurper/types';

/** The same sequence every run */
export function seededRandom(seed = 1): RandomInt {
  let value = seed;
  return (n: number) => {
    value = (value * 1103515245 + 12345) % 2147483648;
    return value % n;
  };
}

export function players(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `p${i + 1}`);
}

/**
 * A new game with a known table: seats p1..pN in order, p1 the first Regent,
 * the last seat the Usurper and the seats before it the Traitors.
 */
export function newGame(count: number, deck?: Edict[]): UsurperState {
  const ids = players(count);
  const state = createGame(ids, seededRandom());
  const traitors = Object.values(state.roles).filter((r) => r === 'traitor').length;

  state.seating = ids;
  state.rotationSeat = 0;
  state.regentId = ids[0];
  state.roles = Object.fromEntries(
    ids.map((id, i): [string, UsurperRole] => {
      if (i === count - 1) return [id, 'usurper'];
      if (i >= count - 1 - traitors) return [id, 'traitor'];
      return [id, 'loyalist'];
    })
  );
  if (deck) {
    state.deck = [...deck];
    state.discard = [];
  }
  return state;
}

export const random = seededRandom(7);

export function act(state: UsurperState, playerId: string, action: Parameters<typeof applyAction>[2]) {
  return applyAction(state, playerId, action, random);
}

/** Everyone alive casts the same ballot, or their own from the map */
export function voteAll(state: UsurperState, ballot: Ballot | Record<string, Ballot>): UsurperState {
  let next = state;
  for (const id of alivePlayers(state)) {
    next = act(next, id, { type: 'vote', ballot: typeof ballot === 'string' ? ballot : ballot[id] });
  }
  return next;
}

/** The Regent names a Steward (the first eligible unless given) and the table elects them */
export function elect(state: UsurperState, stewardId?: string): UsurperState {
  const target = stewardId ?? eligibleStewards(state)[0];
  return voteAll(act(state, state.regentId, { type: 'nominate', targetId: target }), 'aye');
}

/** The Regent names a Steward and the table votes them down */
export function reject(state: UsurperState): UsurperState {
  const target = eligibleStewards(state)[0];
  return voteAll(act(state, state.regentId, { type: 'nominate', targetId: target }), 'nay');
}

/**
 * A whole government: elected, then an edict of the wanted kind is passed.
 * The top 3 of the deck must hold one. Stops before any power is used.
 */
export function govern(state: UsurperState, want: Edict, stewardId?: string): UsurperState {
  let next = elect(state, stewardId);
  if (next.phase !== 'regent_discard') return next;

  // Throw away an edict of the other kind when there is one
  const other = next.hand.findIndex((e) => e !== want);
  next = act(next, next.regentId, { type: 'discard', index: other === -1 ? 0 : other });

  const index = next.hand.indexOf(want);
  if (index === -1) throw new Error(`No ${want} edict reached the Steward`);
  return act(next, next.stewardId as string, { type: 'enact', index });
}

/** A deck of the same edict, long enough for any test */
export function deckOf(edict: Edict, length = 17): Edict[] {
  return Array<Edict>(length).fill(edict);
}

/** One legal move for whoever has to move */
export function randomMove(state: UsurperState, pick: (n: number) => number): [string, UsurperAction] {
  const choose = <T>(items: T[]): T => items[pick(items.length)];
  switch (state.phase) {
    case 'nomination':
      return [state.regentId, { type: 'nominate', targetId: choose(eligibleStewards(state)) }];
    case 'election': {
      const waiting = alivePlayers(state).filter((id) => !state.ballots[id]);
      return [waiting[0], { type: 'vote', ballot: pick(3) === 0 ? 'nay' : 'aye' }];
    }
    case 'regent_discard':
      return [state.regentId, { type: 'discard', index: pick(3) }];
    case 'steward_enact': {
      const steward = state.stewardId as string;
      if (state.traitorEnacted >= 5 && !state.vetoRefused && pick(2) === 0) {
        return [steward, { type: 'ask_veto' }];
      }
      return [steward, { type: 'enact', index: pick(2) }];
    }
    case 'veto':
      return [state.regentId, { type: 'answer_veto', accept: pick(2) === 0 }];
    case 'power':
      return state.power === 'foresight'
        ? [state.regentId, { type: 'use_power' }]
        : [state.regentId, { type: 'use_power', targetId: choose(powerTargets(state)) }];
    default:
      throw new Error(`No move in phase ${state.phase}`);
  }
}
