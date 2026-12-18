/**
 * The assassin phase by the rule brain (src/brains/RuleBrain/assassin.ts), the
 * LLM brain's choice of how to consult, and what the strike prompt is told of
 * the consultation (src/brains/consultation.ts).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, mostNamed, strikeCandidates } from '../src/brains/RuleBrain/assassin.ts';
import { LLMBrain, TALK_SHARE } from '../src/brains/LLMBrain/index.ts';
import { renderConsultation } from '../src/brains/consultation.ts';
import type { BrainContext } from '../src/brains/Brain.ts';
import type { ConsultObservation, GameObservation } from '../src/types/Observation.ts';

const PLAYERS = [
  { id: 'merlin', display_name: 'Mina' },
  { id: 'assassin', display_name: 'Reza' },
  { id: 'percival', display_name: 'Sara' },
  { id: 'morgana', display_name: 'Alice' },
  { id: 'oberon', display_name: 'Omid' },
];
const logger = { info() {}, warn() {}, error() {}, debug() {}, trace() {} };

/** The game as one bot sees it in the assassin phase. */
function ctx(
  me: { id: string; known: string[]; isAssassin?: boolean },
  phase: { can_consult?: boolean; consult?: ConsultObservation | null },
  rng: () => number = () => 0
): BrainContext {
  const isAssassin = me.isAssassin ?? false;
  return {
    identity: { user_id: me.id, display_name: me.id, role: 'evil', role_intel: { known_players: me.known } },
    observation: {
      room: { status: 'started', players: [] },
      game: {
        phase: 'assassin',
        players: PLAYERS,
        is_assassin: isAssassin,
        assassin_phase: {
          assassin_id: 'assassin',
          can_guess: isAssassin,
          can_consult: phase.can_consult ?? false,
          speaks_as: isAssassin ? 'assassin' : null,
          consult: phase.consult ?? null,
        },
      },
    },
    options: {},
    rng,
    logger,
  } as unknown as BrainContext;
}
const theAssassin = { id: 'assassin', known: ['Alice'], isAssassin: true }; // sees Morgana, not Oberon
const morgana = { id: 'morgana', known: ['Reza'] };

const poll = (over: Partial<NonNullable<ConsultObservation['poll']>>, closed = false): ConsultObservation => ({
  mode: 'poll',
  remaining_ms: closed ? 0 : 20_000,
  closed,
  poll: { voters_total: 2, votes_in: 0, can_vote: false, candidate_ids: [], results: null, ...over },
  talk: null,
});
const talk = (over: Partial<NonNullable<ConsultObservation['talk']>>, closed = false): ConsultObservation => ({
  mode: 'talk',
  remaining_ms: closed ? 0 : 40_000,
  closed,
  poll: null,
  talk: { partner_id: null, can_pick: false, teammates: null, ...over },
});

test('the Assassin consults before striking: the rule brain opens a poll', async () => {
  assert.deepEqual(await decide(ctx(theAssassin, { can_consult: true })), { kind: 'assassin_consult', mode: 'poll' });
});

test('having chosen a talk, the Assassin picks one of the teammates offered', async () => {
  const teammates = [{ id: 'morgana', display_name: 'Alice' }, { id: 'oberon', display_name: 'Omid' }];
  const action = await decide(ctx(theAssassin, { consult: talk({ can_pick: true, teammates }) }));
  assert.equal(action?.kind, 'assassin_partner');
  assert.ok(['morgana', 'oberon'].includes((action as { target_id: string }).target_id));
});

test('the Assassin waits while the answers come in, and while the talk runs', async () => {
  assert.equal(await decide(ctx(theAssassin, { consult: poll({ votes_in: 1 }) })), null);
  assert.equal(await decide(ctx(theAssassin, { consult: talk({ partner_id: 'morgana' }) })), null);
});

test('after the poll the Assassin strikes the player its teammates named most', async () => {
  const results = [
    { voter_id: 'morgana', suspect_id: 'merlin' },
    { voter_id: 'oberon', suspect_id: 'merlin' },
  ];
  assert.deepEqual(await decide(ctx(theAssassin, { consult: poll({ votes_in: 2, results }, true) })), {
    kind: 'assassin_guess',
    target_id: 'merlin',
  });
});

test('never a player the Assassin knows to be evil: its teammates, its voters, whoever it talked with', async () => {
  // Oberon answered the poll, so he is evil, though the Assassin never saw him; he named Morgana.
  const results = [{ voter_id: 'oberon', suspect_id: 'morgana' }];
  const afterPoll = poll({ votes_in: 1, results }, true);
  assert.deepEqual(strikeCandidates(ctx(theAssassin, {}), afterPoll), ['merlin', 'percival']);
  assert.deepEqual(mostNamed(afterPoll, ['merlin', 'percival']), [], 'a named teammate is no candidate');
  for (const rng of [() => 0, () => 0.5, () => 0.99]) {
    const action = await decide(ctx(theAssassin, { consult: afterPoll }, rng));
    assert.ok(['merlin', 'percival'].includes((action as { target_id: string }).target_id));
  }
  assert.deepEqual(strikeCandidates(ctx(theAssassin, {}), talk({ partner_id: 'oberon' }, true)), ['merlin', 'percival']);
});

test('with no consultation left to make, the Assassin strikes someone it does not know to be evil', async () => {
  const action = await decide(ctx(theAssassin, { consult: talk({}, true) }));
  assert.equal(action?.kind, 'assassin_guess');
  assert.ok(['merlin', 'percival', 'oberon'].includes((action as { target_id: string }).target_id));
});

test('a tie in the poll is broken among the most named', () => {
  const results = [
    { voter_id: 'morgana', suspect_id: 'merlin' },
    { voter_id: 'oberon', suspect_id: 'percival' },
  ];
  assert.deepEqual(mostNamed(poll({ results }, true), ['merlin', 'percival']).sort(), ['merlin', 'percival']);
  assert.deepEqual(mostNamed(null, ['merlin']), []);
});

test("an evil teammate answers the Assassin's poll, never naming a player it knows to be evil", async () => {
  const open = poll({ can_vote: true, candidate_ids: ['merlin', 'percival', 'oberon'] });
  for (const rng of [() => 0, () => 0.5, () => 0.99]) {
    const action = await decide(ctx({ id: 'morgana', known: ['Reza', 'Omid'] }, { consult: open }, rng));
    assert.equal(action?.kind, 'assassin_poll_vote');
    assert.ok(['merlin', 'percival'].includes((action as { target_id: string }).target_id));
  }
});

test('nobody else moves: a teammate with nothing to answer, a teammate during a talk', async () => {
  assert.equal(await decide(ctx(morgana, {})), null);
  assert.equal(await decide(ctx(morgana, { consult: poll({ can_vote: false, votes_in: 1 }) })), null);
  assert.equal(await decide(ctx(morgana, { consult: talk({ partner_id: 'morgana' }) })), null);
});

test('a smart bot Assassin with a voice talks with a teammate half the time, and polls otherwise', async () => {
  assert.equal(TALK_SHARE, 0.5);
  const brain = new LLMBrain();
  const asked = (rng: number, hasVoice: boolean) =>
    brain.decide({ ...ctx(theAssassin, { can_consult: true }, () => rng), hasVoice });
  assert.deepEqual(await asked(0.2, true), { kind: 'assassin_consult', mode: 'talk' });
  assert.deepEqual(await asked(0.7, true), { kind: 'assassin_consult', mode: 'poll' });
  assert.deepEqual(await asked(0.2, false), { kind: 'assassin_consult', mode: 'poll' }, 'no voice: a poll');
});

test('the strike prompt is told what the consultation gave', () => {
  const game = (consult: ConsultObservation | null) =>
    ctx(theAssassin, { consult }).observation.game as GameObservation;
  assert.match(renderConsultation(game(null)), /did not consult/);
  const results = [
    { voter_id: 'morgana', suspect_id: 'merlin' },
    { voter_id: 'oberon', suspect_id: 'percival' },
  ];
  const polled = renderConsultation(game(poll({ results }, true)));
  assert.match(polled, /Alice suggests Mina/);
  assert.match(polled, /Omid suggests Sara/);
  assert.match(renderConsultation(game(poll({ results: [] }, true))), /nobody answered/);
  assert.match(renderConsultation(game(talk({ partner_id: 'oberon' }, true))), /talked with your evil teammate Omid/);
  assert.match(renderConsultation(game(talk({}, true))), /picked nobody/);
});
