/**
 * LLMBrain — `mode: smart`. The LLM decides the strategic moves; the RuleBrain
 * stays in the loop as gate + fallback.
 *
 * Design (zero duplicated gating):
 *   1. Ask RuleBrain what it would do right now.
 *   2. null / mechanical action (noop, confirm, continue) → pass through.
 *   3. Strategic action (propose, vote, quest, lady, the assassin's strike and
 *      its poll's answer, quiz) → ask the
 *      LLM for the same decision; validate; on ANY failure return RuleBrain's
 *      choice. The game can never stall on the LLM.
 *
 * Hard rules are enforced outside the LLM (mirroring RuleBrain/the server):
 *   - vote_track === 4 → approve (never even ask).
 *   - quest: good always succeeds; lunatic always fails; brute can only fail
 *     Q1-Q3 — the LLM is only consulted when a genuine choice exists.
 *
 * Every decision prompt gets the game so far (the public history and the talk,
 * `gameSoFar.ts`) and the public role setup, through the engine's SmartView.
 */

import type { LLMClient } from '@avalon/shared';
import { createBotLLM } from '../../llm/client.js';
import type { Action } from '../../types/Action.js';
import type { Brain, BrainContext } from '../Brain.js';
import type { GameObservation } from '../../types/Observation.js';
import { RuleBrain } from '../RuleBrain/index.js';
import { seatTable } from '../seats.js';
import { voteReady } from '../voteTiming.js';
import { raceWithDeadline } from '../deadline.js';
import { strikeReady } from '../assassinTiming.js';
import { renderConsultation } from '../consultation.js';
import { strikeCandidates } from '../RuleBrain/assassin.js';

const AUTO_APPROVE_VOTE_TRACK = 4;
/** The assassin's guess on Carbon races the same prompt on Hydrogen (deadline.ts). */
const FAST = { model: 'gemini-4-hydrogen', thinking_level: 'HIGH' } as const;
/** The assassin decides after the consultation: Carbon gets a minute. */
const ASSASSIN_DEADLINE_MS = 60_000;
/** A bot Assassin with a voice talks with one teammate this often; otherwise it polls the team. */
export const TALK_SHARE = 0.5;

export class LLMBrain implements Brain {
  private readonly fallback = new RuleBrain();
  private llm: LLMClient | null = null;
  private llmUnavailable = false;
  /** When the bot first saw the proposal it may vote on. */
  private proposalSeen: { id: string; at: number } | null = null;
  /** When the bot Assassin first saw its consultation closed. */
  private consultClosedSeenAt: number | null = null;

  async decide(ctx: BrainContext): Promise<Action | null> {
    const ruleAction = await this.fallback.decide(ctx);
    if (!ruleAction) return null;

    switch (ruleAction.kind) {
      case 'propose':
        return this.withFallback(ctx, ruleAction, () => this.decidePropose(ctx));
      case 'vote':
        // Vote after the table has talked about the team (voteTiming.ts).
        if (!this.voteTime(ctx)) return null;
        // Hard rule: a 5th rejection auto-loses the game — never consult the LLM.
        if (ctx.observation.game?.vote_track === AUTO_APPROVE_VOTE_TRACK) return ruleAction;
        return this.withFallback(ctx, ruleAction, () => this.decideVote(ctx));
      case 'quest_action':
        // Forced cards (good→success, lunatic→fail, brute Q4+→success) are not
        // decisions — keep the rule action silently; only real choices hit the LLM.
        if (this.questCardForced(ctx)) return ruleAction;
        return this.withFallback(ctx, ruleAction, () => this.decideQuest(ctx));
      case 'lady_investigate':
        return this.withFallback(ctx, ruleAction, () => this.decideLady(ctx));
      case 'assassin_consult':
        // Consult the evil team before the strike: a poll, or (with a voice)
        // a talk with one teammate, picked by the rule brain.
        return ctx.hasVoice && ctx.rng() < TALK_SHARE ? { kind: 'assassin_consult', mode: 'talk' } : ruleAction;
      case 'assassin_poll_vote':
        return this.withFallback(ctx, ruleAction, () => this.decidePoll(ctx));
      case 'assassin_guess': {
        // Name Merlin after the consultation (assassinTiming.ts).
        const consult = ctx.observation.game?.assassin_phase?.consult ?? null;
        if (consult?.closed) this.consultClosedSeenAt ??= Date.now();
        const talked = consult?.mode === 'talk' && consult.talk?.partner_id != null;
        if (!strikeReady({ now: Date.now(), talked, closedSeenAt: this.consultClosedSeenAt })) return null;
        return this.withFallback(ctx, ruleAction, () => this.decideAssassin(ctx));
      }
      case 'merlin_quiz':
        return this.withFallback(ctx, ruleAction, () => this.decideMerlinQuiz(ctx));
      default:
        // Mechanical (noop / confirm_role / continue) — no LLM value.
        return ruleAction;
    }
  }

  /** Run an LLM decision; any failure (or null) falls back to the rule action. */
  private async withFallback(
    ctx: BrainContext,
    ruleAction: Action,
    llmDecision: () => Promise<Action | null>
  ): Promise<Action> {
    if (!this.getLLM(ctx)) return ruleAction;
    try {
      const action = await llmDecision();
      if (action) {
        ctx.logger.info(`[smart] LLM decided: ${JSON.stringify(action)}`);
        return action;
      }
      ctx.logger.warn(`[smart] LLM produced no valid ${ruleAction.kind}; using rule fallback`);
      return ruleAction;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      ctx.logger.warn(`[smart] LLM ${ruleAction.kind} failed (${msg}); using rule fallback`);
      return ruleAction;
    }
  }

  /** Lazy LLM client from env. Missing config → log once, stay rule-based. */
  private getLLM(ctx: BrainContext): LLMClient | null {
    if (this.llm) return this.llm;
    if (this.llmUnavailable) return null;
    this.llm = createBotLLM();
    if (!this.llm) {
      this.llmUnavailable = true;
      ctx.logger.warn('[smart] GCP_PROJECT_ID not set — smart mode degraded to rule decisions');
      return null;
    }
    return this.llm;
  }

  // ── decisions ─────────────────────────────────────────────────────────────

  private async decidePropose(ctx: BrainContext): Promise<Action | null> {
    const game = ctx.observation.game!;
    const size = game.quest_requirement.size;
    const vars = { ...(await this.baseVars(ctx, game)), team_size: size };
    const out = await this.llm!.runJson<{ team: string[]; reason?: string }>('decide-propose.yml', vars);
    this.noteReason(ctx, 'decide-propose.yml', out.reason);
    const ids = this.namesToIds(game, out.team);
    if (!ids || ids.length !== size || new Set(ids).size !== size) return null;
    return { kind: 'propose', team: ids };
  }

  private async decideVote(ctx: BrainContext): Promise<Action | null> {
    const game = ctx.observation.game!;
    const proposal = game.current_proposal;
    const teamNames = proposal
      ? proposal.team_member_ids
          .map((id) => game.players.find((p) => p.id === id)?.display_name ?? id)
          .join(', ')
      : '(unknown)';
    const out = await this.llm!.runJson<{ choice: string; reason?: string }>('decide-vote.yml', {
      ...(await this.baseVars(ctx, game)),
      proposed_team: teamNames,
    });
    this.noteReason(ctx, 'decide-vote.yml', out.reason);
    if (out.choice !== 'approve' && out.choice !== 'reject') return null;
    return { kind: 'vote', choice: out.choice };
  }

  /** True when the quest card is dictated by role/server rules — no choice. */
  private questCardForced(ctx: BrainContext): boolean {
    const game = ctx.observation.game;
    const { identity } = ctx;
    return (
      !game ||
      identity.role !== 'evil' ||
      identity.special_role === 'lunatic' ||
      (identity.special_role === 'brute' && game.current_quest >= 4)
    );
  }

  private async decideQuest(ctx: BrainContext): Promise<Action | null> {
    const game = ctx.observation.game!;
    const out = await this.llm!.runJson<{ choice: string; reason?: string }>('decide-quest.yml', {
      ...(await this.baseVars(ctx, game)),
      fails_required: game.quest_requirement.fails_required,
    });
    this.noteReason(ctx, 'decide-quest.yml', out.reason);
    if (out.choice !== 'success' && out.choice !== 'fail') return null;
    return { kind: 'quest_action', choice: out.choice };
  }

  private async decideLady(ctx: BrainContext): Promise<Action | null> {
    const game = ctx.observation.game!;
    const lady = game.lady_of_lake;
    if (!lady) return null;
    const eligible = game.players.filter(
      (p) =>
        p.id !== ctx.identity.user_id &&
        !lady.investigated_player_ids.includes(p.id) &&
        !lady.previous_lady_holder_ids.includes(p.id)
    );
    const out = await this.llm!.runJson<{ target: string; reason?: string }>('decide-lady.yml', {
      ...(await this.baseVars(ctx, game)),
      eligible_targets: eligible.map((p) => p.display_name).join(', '),
    });
    this.noteReason(ctx, 'decide-lady.yml', out.reason);
    const target = eligible.find((p) => p.display_name === out.target);
    return target ? { kind: 'lady_investigate', target_id: target.id } : null;
  }

  private async decideAssassin(ctx: BrainContext): Promise<Action | null> {
    const game = ctx.observation.game!;
    // Never a player the Assassin knows to be evil: its teammates, and whoever its consultation showed.
    const allowed = new Set(strikeCandidates(ctx, game.assassin_phase?.consult ?? null));
    const candidates = game.players.filter((p) => allowed.has(p.id));
    const vars = {
      ...(await this.baseVars(ctx, game)),
      candidates: candidates.map((p) => p.display_name).join(', '),
      consultation: renderConsultation(game),
    };
    const out = await this.race<{ target: string; reason?: string }>(ctx, 'decide-assassin.yml', vars, ASSASSIN_DEADLINE_MS);
    this.noteReason(ctx, 'decide-assassin.yml', out.reason);
    const target = candidates.find((p) => p.display_name === out.target);
    return target ? { kind: 'assassin_guess', target_id: target.id } : null;
  }

  /** An evil teammate's answer to the Assassin's poll: 30 seconds, so a quick model (decide-poll.yml). */
  private async decidePoll(ctx: BrainContext): Promise<Action | null> {
    const game = ctx.observation.game!;
    const poll = game.assassin_phase?.consult?.poll;
    if (!poll) return null;
    const candidates = game.players.filter((p) => poll.candidate_ids.includes(p.id));
    const assassin = game.players.find((p) => p.id === game.assassin_phase?.assassin_id)?.display_name ?? 'the Assassin';
    const out = await this.llm!.runJson<{ target: string; reason?: string }>('decide-poll.yml', {
      ...(await this.baseVars(ctx, game)),
      candidates: candidates.map((p) => p.display_name).join(', '),
      assassin,
    });
    this.noteReason(ctx, 'decide-poll.yml', out.reason);
    const target = candidates.find((p) => p.display_name === out.target);
    return target ? { kind: 'assassin_poll_vote', target_id: target.id } : null;
  }

  private async decideMerlinQuiz(ctx: BrainContext): Promise<Action | null> {
    const game = ctx.observation.game!;
    const candidates = game.players.filter((p) => p.id !== ctx.identity.user_id);
    const out = await this.llm!.runJson<{ target: string | null; reason?: string }>('decide-merlin-quiz.yml', {
      ...(await this.baseVars(ctx, game)),
      candidates: candidates.map((p) => p.display_name).join(', '),
    });
    this.noteReason(ctx, 'decide-merlin-quiz.yml', out.reason);
    if (out.target === null) return { kind: 'merlin_quiz', target_id: null };
    const target = candidates.find((p) => p.display_name === out.target);
    return target ? { kind: 'merlin_quiz', target_id: target.id } : null;
  }

  // ── prompt context ────────────────────────────────────────────────────────

  /** Vars every decision prompt receives. */
  private async baseVars(ctx: BrainContext, game: GameObservation): Promise<Record<string, string | number>> {
    const smart = ctx.smart;
    return {
      brief: smart ? smart.brief(ctx.identity, ctx.observation) : `You are ${ctx.identity.display_name}, playing Avalon.`,
      seat_table: seatTable(ctx.identity, ctx.observation),
      quest_number: game.current_quest,
      vote_track: game.vote_track,
      team_size: game.quest_requirement.size,
      fails_required: game.quest_requirement.fails_required,
      game_so_far: smart ? await smart.gameSoFar(ctx.observation) : '(the game so far is unavailable)',
      private_read: smart ? smart.privateRead() : '(no read)',
    };
  }

  /** Whether it is time to vote on the current proposal: after the talk about it. */
  private voteTime(ctx: BrainContext): boolean {
    const game = ctx.observation.game;
    const proposal = game?.current_proposal;
    if (!game || !proposal) return true;
    if (this.proposalSeen?.id !== proposal.id) this.proposalSeen = { id: proposal.id, at: Date.now() };
    const ready = voteReady({
      now: Date.now(),
      proposalSeenAt: this.proposalSeen.at,
      votesCast: game.votes_submitted,
      others: game.players.length - 1,
      clock: ctx.talkClock ?? null,
    });
    return ready;
  }

  /** A Carbon move raced against the same prompt on Hydrogen, with a deadline. */
  private async race<T>(ctx: BrainContext, prompt: string, vars: Record<string, string | number>, deadlineMs: number): Promise<T> {
    const started = Date.now();
    const { value, from } = await raceWithDeadline(
      this.llm!.runJson<T>(prompt, vars),
      this.llm!.runJson<T>(prompt, vars, FAST),
      deadlineMs
    );
    ctx.logger.info(`[smart] ${prompt}: ${from === 'primary' ? 'Carbon' : 'Hydrogen (Carbon past its deadline)'} answered, ${Math.round((Date.now() - started) / 1000)} s`);
    return value;
  }

  /** Log the model's one-sentence reason, for reading a game afterwards. */
  private noteReason(ctx: BrainContext, prompt: string, reason: string | undefined): void {
    if (reason) ctx.logger.info(`[smart] ${prompt} reason: ${reason}`);
  }

  /** Map display names back to player ids; null if any name doesn't resolve. */
  private namesToIds(game: GameObservation, names: string[]): string[] | null {
    if (!Array.isArray(names)) return null;
    const ids: string[] = [];
    for (const name of names) {
      const p = game.players.find((pl) => pl.display_name === name);
      if (!p) return null;
      ids.push(p.id);
    }
    return ids;
  }
}
