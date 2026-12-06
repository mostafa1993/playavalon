/**
 * UsurperEngine — a bot's whole life in a Usurper room:
 *
 *   sign in ─► take a seat ─► wait for the manager to start ─► play ─► exit
 *
 * It polls the app's HTTP API like a browser does, so it only ever sees its
 * own view of the game, and plays by rules (brain.ts). Before each move it
 * waits a moment, as a person would, then looks again and decides on what it
 * sees then.
 *
 * It has no voice and no model: a bot whose config says `mode: smart` plays
 * Usurper by the same rules as the others. One engine per process, as for
 * Avalon (AgentEngine).
 */

import type { ResolvedAgentConfig } from '../config/loader.js';
import type { AgentLogger } from '../util/logger.js';
import { ApiError, type ApiClient } from '../engine/ApiClient.js';
import type { SessionManager } from '../engine/SessionManager.js';
import { connect, joinRoom, startHeartbeat } from '../engine/connect.js';
import { randomDelayMs, sleep } from '../util/jitter.js';
import { decideMove, newMemory, remember } from './brain.js';
import type { UsurperGameResponse, UsurperMove } from './types.js';

export interface UsurperEngineOptions {
  config: ResolvedAgentConfig;
  roomCode: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  logger: AgentLogger;
}

export class UsurperEngine {
  private readonly opts: UsurperEngineOptions;
  private readonly logger: AgentLogger;
  private session: SessionManager | null = null;
  private api!: ApiClient;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private alive = true;
  private readonly memory = newMemory();

  constructor(opts: UsurperEngineOptions) {
    this.opts = opts;
    this.logger = opts.logger;
  }

  /** Returns when the game ends, the room or the seat is gone, or on SIGINT/SIGTERM. */
  async run(): Promise<void> {
    const shutdown = (sig: string) => {
      this.logger.info(`got ${sig}, shutting down`);
      this.alive = false;
    };
    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));

    try {
      const { session, api } = await connect(this.opts);
      this.session = session;
      this.api = api;
      this.heartbeatTimer = startHeartbeat(api, this.opts.config.runtime.heartbeat_interval_ms, this.logger);
      await joinRoom(api, this.opts.roomCode, this.logger);

      const gameId = await this.waitForStart();
      if (gameId) await this.play(gameId);
    } finally {
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.session?.stop();
      this.logger.info('clean exit');
    }
  }

  /** The room's game once the manager starts it; null when the room or the seat is gone first. */
  private async waitForStart(): Promise<string | null> {
    const pollMs = this.opts.config.runtime.observation_poll_ms;
    this.logger.info('waiting for the game to start');

    while (this.alive) {
      try {
        const { data } = await this.api.getRoom(this.opts.roomCode);
        if (data.room.status === 'closed') {
          this.logger.info('room closed; exiting');
          return null;
        }
        if (data.room.status === 'started') {
          const link = await this.api.getRoomGame(this.opts.roomCode);
          if (link.data.has_game && link.data.game_id) return link.data.game_id;
        }
      } catch (err) {
        // The room was deleted, or the manager lowered the bot count and this
        // seat was taken away: nothing left to do here.
        if (err instanceof ApiError && (err.code === 'ROOM_NOT_FOUND' || err.code === 'NOT_ROOM_MEMBER')) {
          this.logger.info(`no longer in the room (${err.code}); exiting`);
          return null;
        }
        this.logger.error('could not read the room', err);
      }
      await sleep(pollMs);
    }
    return null;
  }

  private async play(gameId: string): Promise<void> {
    const pollMs = this.opts.config.runtime.observation_poll_ms;
    this.logger.info(`game ${gameId} started`);

    while (this.alive) {
      const game = await this.look(gameId);
      if (game === 'gone') return;
      if (!game) {
        await sleep(pollMs);
        continue;
      }
      if (game.ended_at || game.view.phase === 'game_over') {
        this.logger.info('game over; exiting');
        return;
      }

      const first = decideMove(game.view, this.memory, Math.random);
      if (!first) {
        await sleep(pollMs);
        continue;
      }

      // Think for a moment, then decide on the table as it stands then
      const [min, max] = this.timingFor(first.type);
      await sleep(randomDelayMs(min, max));
      const fresh = await this.look(gameId);
      if (fresh === 'gone') return;
      if (!fresh) continue;
      const move = decideMove(fresh.view, this.memory, Math.random);
      if (!move) continue;

      try {
        await this.api.usurperMove(gameId, move);
        remember(this.memory, fresh.view, move);
        this.logger.info(`round ${fresh.view.round}: ${describe(move, fresh)}`);
      } catch (err) {
        // 409: the game moved on between the look and the move
        if (err instanceof ApiError && err.status === 409) {
          this.logger.debug(`${move.type} refused (${err.code}); looking again`);
        } else {
          this.logger.error(`${move.type} failed`, err);
          await sleep(pollMs);
        }
      }
    }
  }

  /** The game now; null when the read failed and is worth another try; 'gone' when it never will work. */
  private async look(gameId: string): Promise<UsurperGameResponse | 'gone' | null> {
    try {
      return await this.api.getUsurperGame(gameId);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
        this.logger.info(`the game is no longer this bot's to play (${err.code}); exiting`);
        return 'gone';
      }
      this.logger.error('could not read the game', err);
      return null;
    }
  }

  /** How long to think before a move, from the timings the bot's config already has. */
  private timingFor(kind: UsurperMove['type']): [number, number] {
    const timing = this.opts.config.timing;
    switch (kind) {
      case 'nominate': return timing.propose_team_ms;
      case 'vote': return timing.vote_ms;
      case 'discard':
      case 'enact': return timing.quest_action_ms;
      case 'ask_veto':
      case 'answer_veto': return timing.vote_ms;
      case 'use_power': return timing.lady_investigate_ms;
    }
  }
}

/** A move in words, for the log. Never what the bot holds: logs are read by people who may be playing. */
function describe(move: UsurperMove, game: UsurperGameResponse): string {
  const name = (id: string | undefined) =>
    game.view.players.find((p) => p.id === id)?.display_name ?? 'someone';
  switch (move.type) {
    case 'nominate': return `named ${name(move.targetId)} as Steward`;
    case 'vote': return 'voted';
    case 'discard': return 'discarded an edict';
    case 'enact': return 'passed an edict';
    case 'ask_veto': return 'asked for a veto';
    case 'answer_veto': return `${move.accept ? 'agreed to' : 'refused'} the veto`;
    case 'use_power':
      return game.view.power === 'foresight'
        ? 'used Foresight'
        : `used ${game.view.power} on ${name(move.targetId)}`;
  }
}
