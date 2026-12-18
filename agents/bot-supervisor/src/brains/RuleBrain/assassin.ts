/**
 * assassin — the assassin phase (good has won three quests).
 *
 * The Assassin alone decides who Merlin is, and may first consult the evil
 * team once: a 30-second poll of the other evil players, or a 50-second talk
 * with one of them (the app's src/lib/domain/assassin-consult.ts).
 *
 * The Assassin, by the rules here:
 *   1. consults: opens a poll (the rule brain has no voice; the LLM brain may
 *      choose a talk instead);
 *   2. having chosen a talk, picks a teammate at random;
 *   3. waits for the consultation to close;
 *   4. strikes: the player its teammates named most in the poll, else anyone
 *      it doesn't know to be evil. Those who answered its poll, and whoever it
 *      talked with, are evil: never them.
 *
 * An evil teammate answers the Assassin's poll: anyone it doesn't know to be
 * evil, at random. Everyone else does nothing in this phase.
 */

import type { Action } from '../../types/Action.js';
import type { ConsultObservation } from '../../types/Observation.js';
import type { BrainContext } from '../Brain.js';
import { knownPlayerIds, sample, selfId } from './heuristics.js';

export async function decide(ctx: BrainContext): Promise<Action | null> {
  const game = ctx.observation.game;
  if (!game) return null;
  if (game.phase !== 'assassin') return null;
  const phase = game.assassin_phase;
  if (!phase) return null;
  const consult = phase.consult;

  if (!game.is_assassin) return answerPoll(ctx, consult);

  if (phase.can_consult) return { kind: 'assassin_consult', mode: 'poll' };

  if (consult?.talk?.can_pick && consult.talk.teammates && consult.talk.teammates.length > 0) {
    const partner = sample(consult.talk.teammates, 1, ctx.rng)[0]!;
    ctx.logger.debug(`intend: assassin_partner target=${partner.id}`);
    return { kind: 'assassin_partner', target_id: partner.id };
  }

  // The answers are coming in, or the talk is under way.
  if (consult && !consult.closed) return null;
  if (!phase.can_guess) return null;

  const candidates = strikeCandidates(ctx, consult);
  if (candidates.length === 0) {
    ctx.logger.warn('assassin: no candidates after filtering known evil + self');
    return null;
  }
  const named = mostNamed(consult, candidates);
  const target = sample(named.length > 0 ? named : candidates, 1, ctx.rng)[0]!;
  ctx.logger.debug(`intend: assassin_guess target=${target}`);
  return { kind: 'assassin_guess', target_id: target };
}

/** Everyone the Assassin doesn't know to be evil: not itself, its known teammates, its poll's voters, its talk's partner. */
export function strikeCandidates(ctx: BrainContext, consult: ConsultObservation | null): string[] {
  const evil = new Set(knownPlayerIds(ctx));
  evil.add(selfId(ctx));
  for (const answer of consult?.poll?.results ?? []) evil.add(answer.voter_id);
  if (consult?.talk?.partner_id) evil.add(consult.talk.partner_id);
  return (ctx.observation.game?.players ?? []).map((p) => p.id).filter((id) => !evil.has(id));
}

/** The candidates the poll named most often; none if the poll named no candidate. */
export function mostNamed(consult: ConsultObservation | null, candidates: readonly string[]): string[] {
  const count = new Map<string, number>();
  for (const answer of consult?.poll?.results ?? []) {
    if (candidates.includes(answer.suspect_id)) count.set(answer.suspect_id, (count.get(answer.suspect_id) ?? 0) + 1);
  }
  const top = Math.max(0, ...count.values());
  return top === 0 ? [] : [...count].filter(([, n]) => n === top).map(([id]) => id);
}

/** An evil teammate's answer to the Assassin's poll. */
function answerPoll(ctx: BrainContext, consult: ConsultObservation | null): Action | null {
  const poll = consult?.poll;
  if (!poll?.can_vote) return null;
  const evil = new Set(knownPlayerIds(ctx));
  const unknown = poll.candidate_ids.filter((id) => !evil.has(id));
  const pool = unknown.length > 0 ? unknown : poll.candidate_ids;
  if (pool.length === 0) return null;
  const target = sample(pool, 1, ctx.rng)[0]!;
  ctx.logger.debug(`intend: assassin_poll_vote target=${target}`);
  return { kind: 'assassin_poll_vote', target_id: target };
}
