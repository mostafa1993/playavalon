/**
 * DiscussionTalk — a smart bot in the Assassin's talk with one evil teammate,
 * as a conversation (plans 2026-11-15-2100 row D, 2026-12-18-1530 row C).
 *
 * Before striking, the Assassin may talk with one evil teammate for what is
 * left of 50 seconds, every other microphone closed (the app's
 * src/lib/domain/assassin-consult.ts). A bot takes part when it is one of the
 * two: the Assassin, or the teammate picked. `sync` reads that from the game
 * state on every observation and starts or stops the bot's part; nobody else
 * says a word.
 *
 * The talk is short, so an evil bot that may yet be picked drafts its read of
 * Merlin as the assassin phase begins, and opens with it within a second or
 * two of being picked. A bot Assassin opens with who it is leaning to, and
 * asks.
 *
 * The room's ears send each phrase a person says as soon as it is said, and
 * "X is talking" while they talk; the other bot's lines come as it says them.
 * After each line from the other, the bot decides whether to answer
 * (discussion-reply.yml, Hydrogen LOW, a few seconds) — when spoken to, when
 * it disagrees, or when it has a point about Merlin. A reply overtaken by
 * newer talk while it was being written is dropped and thought again. To
 * speak, the bot asks the supervisor for the floor (one bot at a time), waits
 * until nobody is talking, and says one or two sentences. Two bots talking
 * stop after MAX_BOT_RUN bot lines in a row.
 */

import type { LLMClient } from '@avalon/shared';
import type { SmartView } from '../brains/smartView.js';
import type { FromBot } from '../supervisor/roomRelay.js';
import type { Identity } from '../types/Identity.js';
import type { Observation } from '../types/Observation.js';
import type { AgentLogger } from '../util/logger.js';
import { seatTable } from '../brains/seats.js';
import { hedged } from './hedge.js';
import type { DiscussionLine, TalkMemory } from './talkMemory.js';
import type { VoiceLayer } from './voiceLayer.js';

export interface DiscussionTalkDeps {
  voice: VoiceLayer;
  talk: TalkMemory;
  llm: LLMClient;
  smart: SmartView;
  identity: () => Identity | null;
  fetch: () => Promise<Observation>;
  tell: (message: FromBot) => void;
  logger: AgentLogger;
}

/** Bot lines in a row after which a bot no longer answers a bot. */
export const MAX_BOT_RUN = 2;
/** Nobody has been heard talking for this long: the bot may speak. */
export const QUIET_MS = 1_000;
/** How long the bot waits for quiet (or for the floor) before letting its reply go. */
const WAIT_FOR_TURN_MS = 12_000;
/** A reply is one or two sentences. */
const REPLY_SECONDS = 20;
/** The opening: a little more thought, nobody is waiting on it yet. */
const OPENING = { model: 'gemini-4-hydrogen', thinking_level: 'MEDIUM', timeout_seconds: 30 } as const;
/** A person still talking is waited for (this long at most) before deciding: a line comes in phrases. */
const SETTLE_MAX_MS = 8_000;
/** A decision not back in this long gets a second call alongside (the opening: OPENING_HEDGE_MS). */
const HEDGE_MS = 4_500;
const OPENING_HEDGE_MS = 10_000;

/** The bot's part in the talk. */
export type TalkPart = 'assassin' | 'partner';

/** The bot's part in a talk under way, from the game state; null: no talk runs, or it is neither of the two. */
export function talkPart(obs: Observation): TalkPart | null {
  const phase = obs.game?.phase === 'assassin' ? obs.game.assassin_phase : null;
  const consult = phase?.consult;
  if (!phase || !consult || consult.mode !== 'talk' || consult.closed || !consult.talk?.partner_id) return null;
  return phase.speaks_as === 'assassin' || phase.speaks_as === 'partner' ? phase.speaks_as : null;
}

/**
 * Whether an evil bot may yet be picked for the talk: the assassin phase, it
 * is not the Assassin, and the Assassin has neither chosen a poll nor picked
 * anyone, with time still to pick.
 */
export function mayBePicked(obs: Observation, role: Identity['role']): boolean {
  const game = obs.game;
  const phase = game?.phase === 'assassin' ? game.assassin_phase : null;
  if (!game || !phase || game.is_assassin || role !== 'evil') return false;
  const consult = phase.consult;
  if (!consult) return true;
  return consult.mode === 'talk' && !consult.closed && consult.talk?.partner_id == null;
}

/** What the prompt tells the bot of its part, and what it opens with. */
export function yourPart(obs: Observation): { text: string; opening: string } {
  const game = obs.game;
  const nameOf = (id: string | null | undefined) => game?.players.find((p) => p.id === id)?.display_name ?? null;
  if (game?.is_assassin) {
    const partner = nameOf(game.assassin_phase?.consult?.talk?.partner_id) ?? 'your teammate';
    return {
      text:
        `You are the Assassin, and you picked ${partner} to talk with: say who you are leaning to, ask what ` +
        `${partner} thinks, and weigh the answer. The decision is yours.`,
      opening: `The talk has just started: tell ${partner} in a few words who you are leaning to, and ask who they think Merlin is.`,
    };
  }
  const assassin = nameOf(game?.assassin_phase?.assassin_id) ?? 'the Assassin';
  return {
    text: `The Assassin is ${assassin}, who picked you to talk with: help ${assassin} decide.`,
    opening: `The talk has just started: tell ${assassin} who you think Merlin is, and why.`,
  };
}

/** Whether the latest line calls for a decision: someone else's, and not a bot's past MAX_BOT_RUN in a row. */
export function worthDeciding(lines: readonly DiscussionLine[], me: string): boolean {
  const last = lines.at(-1);
  if (!last || last.speaker === me) return false;
  return !last.fromBot || botRun(lines) < MAX_BOT_RUN;
}

/** How many lines at the end were said by bots. */
export function botRun(lines: readonly DiscussionLine[]): number {
  let n = 0;
  for (let i = lines.length - 1; i >= 0 && lines[i]?.fromBot; i -= 1) n += 1;
  return n;
}

/** Whether anyone was heard talking within QUIET_MS of `now`. */
export function someoneTalking(lastTalking: ReadonlyMap<string, number>, now: number): boolean {
  for (const at of lastTalking.values()) if (now - at < QUIET_MS) return true;
  return false;
}

export class DiscussionTalk {
  private active = false;
  private deciding = false;
  private again = false;
  private readonly lastTalking = new Map<string, number>();
  private floorGranted: (() => void) | null = null;
  /** The read of Merlin drafted ahead, in case the Assassin picks this bot; null once used. */
  private draft: Promise<string | null> | null = null;
  private drafted = false;
  /** When the talk's time is up, on this clock; speech stops there. */
  private endsAt = Number.POSITIVE_INFINITY;

  constructor(private readonly d: DiscussionTalkDeps) {}

  /**
   * The game as just observed: take part while a talk runs in which this bot
   * is the Assassin or the picked teammate; otherwise be out of it, and have a
   * read drafted if it may yet be picked.
   */
  sync(obs: Observation): void {
    const me = this.d.identity();
    // No game in the observation: a read that failed, not news.
    if (!me || !obs.game) return;
    if (talkPart(obs)) {
      this.endsAt = Date.now() + (obs.game.assassin_phase?.consult?.remaining_ms ?? 0);
      this.start();
      return;
    }
    if (this.active) {
      this.d.logger.info('[discussion] the talk is over');
      this.stop();
    }
    if (mayBePicked(obs, me.role)) this.prepare(me);
  }

  /** The talk started with this bot in it: it opens. */
  start(): void {
    if (this.active || !this.d.identity()) return;
    this.active = true;
    this.d.logger.info('[discussion] in the talk');
    void this.decide(true);
  }

  stop(): void {
    this.active = false;
    this.floorGranted?.();
  }

  /** Draft the opening once, ahead of being picked. */
  private prepare(me: Identity): void {
    if (this.drafted) return;
    this.drafted = true;
    this.d.logger.info('[discussion] drafting my read of Merlin, in case the Assassin picks me');
    this.draft = hedged(() => this.write(me, true), OPENING_HEDGE_MS).catch((err) => {
      this.d.logger.warn(`[discussion] drafting failed: ${(err as Error).message}`);
      return null;
    });
  }

  /** The opening: the draft written ahead if there is one, else written now. */
  private async opening(me: Identity): Promise<string> {
    const draft = this.draft;
    this.draft = null;
    const ready = draft ? await draft : null;
    return ready || hedged(() => this.write(me, true), OPENING_HEDGE_MS);
  }

  /** Someone else said a line (already in the talk memory). */
  onLine(): void {
    if (!this.active) return;
    if (this.deciding) {
      this.again = true;
      return;
    }
    void this.decide(false);
  }

  /** A person is talking right now. */
  onTalking(speaker: string): void {
    this.lastTalking.set(speaker, Date.now());
  }

  /** The supervisor gave this bot the floor. */
  onFloor(): void {
    const granted = this.floorGranted;
    this.floorGranted = null;
    if (granted) granted();
    else this.d.tell({ type: 'floor-release' }); // not waiting for it any more
  }

  private async decide(opening: boolean): Promise<void> {
    this.deciding = true;
    try {
      do {
        this.again = false;
        const me = this.d.identity();
        if (!this.active || !me) return;
        // A person's line comes in phrases, one per pause: decide once they have finished.
        if (!opening) await this.untilQuiet(SETTLE_MAX_MS);
        const lines = this.d.talk.discussion();
        if (!opening && !worthDeciding(lines, me.display_name)) return;
        const heardBefore = lines.length;
        const started = Date.now();
        try {
          const reply = opening ? await this.opening(me) : await hedged(() => this.write(me, false), HEDGE_MS);
          this.d.logger.info(`[discussion] ${reply ? 'reply' : 'staying quiet'} decided in ${((Date.now() - started) / 1000).toFixed(1)} s${opening ? ' (opening)' : ''}`);
          opening = false;
          if (this.d.talk.discussion().length !== heardBefore) {
            this.d.logger.info('[discussion] more was said meanwhile; thinking again');
            this.again = true;
            continue;
          }
          if (reply) await this.say(me, reply, heardBefore);
        } catch (err) {
          // A line heard meanwhile (again) still gets its answer.
          this.d.logger.warn(`[discussion] replying failed: ${(err as Error).message}`);
          opening = false;
        }
      } while (this.again && this.active);
    } finally {
      this.deciding = false;
    }
  }

  /** Until nobody has been heard talking for QUIET_MS, at most `maxMs`. */
  private async untilQuiet(maxMs: number): Promise<void> {
    const until = Date.now() + maxMs;
    while (someoneTalking(this.lastTalking, Date.now()) && Date.now() < until) await sleep(100);
  }

  private async write(me: Identity, opening: boolean): Promise<string> {
    const obs = await this.d.fetch();
    const lines = this.d.talk.discussion();
    const last = lines.at(-1);
    const part = yourPart(obs);
    const out = await this.d.llm.runJson<{ reply?: string }>(
      'discussion-reply.yml',
      {
        brief: this.d.smart.brief(me, obs),
        seat_table: seatTable(me, obs),
        game_so_far: await this.d.smart.gameSoFar(obs),
        private_read: this.d.smart.privateRead(),
        discussion: lines.length ? lines.map(render).join('\n') : '(nothing yet)',
        last_line: opening || !last ? part.opening : render(last),
        you: me.display_name,
        your_part: part.text,
      },
      opening ? OPENING : undefined
    );
    return (out.reply ?? '').trim();
  }

  /** Get the floor, wait for quiet, say it; drop it if someone spoke meanwhile. */
  private async say(me: Identity, reply: string, heardBefore: number): Promise<void> {
    const granted = new Promise<void>((resolve) => {
      this.floorGranted = resolve;
    });
    this.d.tell({ type: 'floor-request' });
    const gotFloor = await Promise.race([granted.then(() => true), sleep(WAIT_FOR_TURN_MS).then(() => false)]);
    this.floorGranted = null;
    try {
      if (!gotFloor || !this.active) {
        this.d.logger.info('[discussion] no floor in time; letting the reply go');
        return;
      }
      const waitUntil = Date.now() + WAIT_FOR_TURN_MS;
      while (someoneTalking(this.lastTalking, Date.now()) && Date.now() < waitUntil) await sleep(200);
      if (this.d.talk.discussion().length !== heardBefore) {
        this.d.logger.info('[discussion] someone spoke while I waited; thinking again');
        this.again = true;
        return;
      }
      // My line goes into the record as I start it: a person who answers while I
      // speak comes after it, and is the latest line when I think again.
      const line = this.d.talk.addDiscussion(me.display_name, reply, true);
      const spoken = await this.d.voice.say(reply, Date.now(), {
        free: true,
        maxSeconds: REPLY_SECONDS,
        // Not a sentence past the talk's time: every microphone but the Assassin's closes then.
        keepGoing: () => this.active && Date.now() < this.endsAt,
      });
      if (spoken) {
        if (line) line.text = spoken;
        this.d.logger.info(`[mouth] said in the discussion: ${spoken}`);
        this.d.tell({ type: 'discussed', speaker: me.display_name, text: spoken });
      } else {
        this.d.talk.removeDiscussion(line);
      }
    } finally {
      if (gotFloor) this.d.tell({ type: 'floor-release' });
    }
  }
}

function render(line: DiscussionLine): string {
  return `${line.speaker}${line.fromBot ? ' [bot]' : ''}: ${line.text}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
