import test from 'node:test';
import assert from 'node:assert/strict';
import { decideMove, newMemory, remember, suspicions, type BotMemory } from '../src/usurper/brain.ts';
import type { UsurperMove, UsurperView } from '../src/usurper/types.ts';
// The app's own rules and views: the bot is tested against the real game.
import { applyAction, createGame } from '../../../src/lib/usurper/engine.ts';
import { viewFor } from '../../../src/lib/usurper/view.ts';
import type { UsurperState } from '../../../src/lib/usurper/types.ts';

/** The same numbers every run */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const ids = (count: number) => Array.from({ length: count }, (_, i) => `p${i + 1}`);

function viewOf(state: UsurperState, playerId: string): UsurperView {
  const names = Object.fromEntries(state.seating.map((id) => [id, id.toUpperCase()]));
  const connected = Object.fromEntries(state.seating.map((id) => [id, true]));
  return viewFor(state, playerId, { displayNames: names, connected, abandoned: false });
}

/** A whole game with a bot in every seat; the state it ends in */
function playGame(playerCount: number, seed: number): UsurperState {
  const rng = seeded(seed);
  const randomInt = (n: number) => Math.floor(rng() * n);
  let state = createGame(ids(playerCount), randomInt);
  const memories = new Map<string, BotMemory>(state.seating.map((id) => [id, newMemory()]));

  for (let moves = 0; state.phase !== 'game_over'; moves += 1) {
    assert.ok(moves < 2000, 'the game never ended');
    let moved = false;
    for (const id of state.seating) {
      const view = viewOf(state, id);
      const move = decideMove(view, memories.get(id)!, rng);
      if (!move) continue;
      // The rules throw on a move that isn't allowed: a bot never makes one
      state = applyAction(state, id, move, randomInt);
      remember(memories.get(id)!, view, move);
      moved = true;
      break;
    }
    assert.ok(moved, `nobody had a move in phase ${state.phase}`);
  }
  return state;
}

test('bots in every seat play whole games at every table size, and both sides win some', () => {
  const reasons = new Set<string>();
  const winners = new Map<string, number>();
  for (let count = 5; count <= 10; count += 1) {
    for (let seed = 1; seed <= 40; seed += 1) {
      const state = playGame(count, count * 1000 + seed);
      reasons.add(state.winReason!);
      winners.set(state.winner!, (winners.get(state.winner!) ?? 0) + 1);
    }
  }
  assert.ok((winners.get('loyalists') ?? 0) >= 30, `loyalists rarely win: ${[...winners]}`);
  assert.ok((winners.get('traitors') ?? 0) >= 30, `traitors rarely win: ${[...winners]}`);
  assert.ok(reasons.size >= 3, `only these endings: ${[...reasons]}`);
});

/** A 5-player view to adjust: p1 is this bot, the Regent; nothing has happened yet */
function baseView(over: Partial<UsurperView> = {}): UsurperView {
  return {
    phase: 'nomination',
    round: 1,
    players: ids(5).map((id) => ({ id, display_name: id, alive: true, not_usurper: false, role: null })),
    me: { id: 'p1', role: 'loyalist', alive: true },
    board: { loyal: 0, traitor: 0, unrest: 0 },
    regent_id: 'p1',
    steward_id: null,
    eligible_steward_ids: ['p2', 'p3', 'p4', 'p5'],
    power_target_ids: [],
    power: null,
    my_ballot: null,
    hand: null,
    can_ask_veto: false,
    my_inquiries: [],
    log: [],
    ...over,
  };
}

const withRoles = (view: UsurperView, roles: Record<string, 'traitor' | 'usurper'>): UsurperView => ({
  ...view,
  players: view.players.map((p) => ({ ...p, role: roles[p.id] ?? p.role })),
});

const always = (value: number) => () => value;

test('a Regent throws away what its side does not want', () => {
  const hand = { phase: 'regent_discard' as const, hand: ['loyal', 'traitor', 'loyal'] as const };
  const loyalist = baseView({ ...hand, hand: [...hand.hand] });
  assert.deepEqual(decideMove(loyalist, newMemory(), always(0.5)), { type: 'discard', index: 1 });

  const traitor = baseView({ ...hand, hand: [...hand.hand], me: { id: 'p1', role: 'traitor', alive: true } });
  assert.deepEqual(decideMove(traitor, newMemory(), always(0.5)), { type: 'discard', index: 0 });
});

test('the Usurper plays as a Loyalist until four Traitor edicts are out', () => {
  const early = baseView({
    phase: 'regent_discard',
    hand: ['traitor', 'loyal', 'traitor'],
    me: { id: 'p1', role: 'usurper', alive: true },
  });
  assert.deepEqual(decideMove(early, newMemory(), always(0.5)), { type: 'discard', index: 0 });
  const late = { ...early, board: { loyal: 0, traitor: 4, unrest: 0 } };
  assert.deepEqual(decideMove(late, newMemory(), always(0.5)), { type: 'discard', index: 1 });
});

test('a Loyalist Steward handed two Traitor edicts asks for a veto when it can', () => {
  const view = baseView({ phase: 'steward_enact', regent_id: 'p2', steward_id: 'p1', hand: ['traitor', 'traitor'] });
  assert.deepEqual(decideMove(view, newMemory(), always(0.5)), { type: 'enact', index: 0 });
  assert.deepEqual(decideMove({ ...view, can_ask_veto: true }, newMemory(), always(0.5)), { type: 'ask_veto' });
});

test('a Regent agrees to a veto only when neither edict is one it wants', () => {
  const veto = baseView({ phase: 'veto', steward_id: 'p2', hand: ['traitor', 'traitor'] });
  assert.deepEqual(decideMove(veto, newMemory(), always(0.5)), { type: 'answer_veto', accept: true });
  const traitor = { ...veto, me: { id: 'p1', role: 'traitor' as const, alive: true } };
  assert.deepEqual(decideMove(traitor, newMemory(), always(0.5)), { type: 'answer_veto', accept: false });
});

test('a Traitor Regent names the Usurper once three Traitor edicts are out', () => {
  const view = withRoles(
    baseView({ me: { id: 'p1', role: 'traitor', alive: true }, board: { loyal: 0, traitor: 3, unrest: 0 } }),
    { p4: 'usurper' }
  );
  assert.deepEqual(decideMove(view, newMemory(), always(0.1)), { type: 'nominate', targetId: 'p4' });
});

test('a Traitor never turns a power on its own side', () => {
  const rng = seeded(7);
  const view = withRoles(
    baseView({
      phase: 'power',
      power: 'execution',
      power_target_ids: ['p2', 'p3', 'p4', 'p5'],
      me: { id: 'p1', role: 'traitor', alive: true },
    }),
    { p2: 'traitor', p4: 'usurper' }
  );
  for (let i = 0; i < 200; i += 1) {
    const move = decideMove(view, newMemory(), rng) as Extract<UsurperMove, { type: 'use_power' }>;
    assert.ok(move.targetId === 'p3' || move.targetId === 'p5', `executed ${move.targetId}`);
  }
});

test('a Loyalist votes down a player its Inquiry showed to be a Traitor, and executes them', () => {
  const known = { my_inquiries: [{ target_id: 'p3', allegiance: 'traitor' as const }] };
  const election = baseView({ ...known, phase: 'election', regent_id: 'p2', steward_id: 'p3' });
  const rng = seeded(11);
  let nays = 0;
  for (let i = 0; i < 200; i += 1) {
    const move = decideMove(election, newMemory(), rng) as Extract<UsurperMove, { type: 'vote' }>;
    if (move.ballot === 'nay') nays += 1;
  }
  assert.ok(nays > 180, `only ${nays} nays of 200`);

  const execution = baseView({ ...known, phase: 'power', power: 'execution', power_target_ids: ['p2', 'p3', 'p4', 'p5'] });
  assert.deepEqual(decideMove(execution, newMemory(), seeded(3)), { type: 'use_power', targetId: 'p3' });
});

test('a Regent remembers what it handed over, and knows a Steward who chose the Traitor edict', () => {
  const memory = newMemory();
  const asRegent = baseView({ phase: 'regent_discard', steward_id: 'p2', hand: ['traitor', 'loyal', 'traitor'] });
  const discard = decideMove(asRegent, memory, always(0.5))!;
  remember(memory, asRegent, discard);
  assert.deepEqual(memory.passed[1], ['loyal', 'traitor']);

  const passed = (edict: 'loyal' | 'traitor') =>
    baseView({
      round: 2,
      log: [{ type: 'enacted', round: 1, edict, by: 'government', regentId: 'p1', stewardId: 'p2' }],
    });
  assert.ok(suspicions(passed('traitor'), memory).get('p2')! >= 5);
  assert.ok(suspicions(passed('loyal'), memory).get('p2')! < 0);
  // Handed two Traitor edicts, the Steward had no choice
  assert.equal(suspicions(passed('traitor'), { passed: { 1: ['traitor', 'traitor'] } }).get('p2'), 0);
});

test('an executed bot, and a bot that has voted, make no move', () => {
  assert.equal(decideMove(baseView({ me: { id: 'p1', role: 'loyalist', alive: false } }), newMemory(), always(0.5)), null);
  const voted = baseView({ phase: 'election', regent_id: 'p2', steward_id: 'p3', my_ballot: 'aye' });
  assert.equal(decideMove(voted, newMemory(), always(0.5)), null);
});
