/**
 * ApiClient — typed wrapper around fetch() for the playavalon HTTP API.
 *
 *   - Attaches `Authorization: Bearer <jwt>` on every call (using a JWT
 *     supplied by SessionManager).
 *   - Transparent retry on transient failures (5xx) with exponential backoff.
 *   - One-time retry on 401: trigger a session refresh and try again.
 *   - Expected 4xx errors (NOT_LEADER, INVALID_PHASE, already-acted) are
 *     returned as structured `ApiError` so the Brain/Executor can handle
 *     them without try/catch noise.
 *
 * Phase 0 only needs the auth + room + role + confirm endpoints.
 * The rest are added as later phases need them.
 */

import type { SessionManager } from './SessionManager.js';
import type { AgentLogger } from '../util/logger.js';
import { sleep } from '../util/jitter.js';
import type { GameHistory } from '../types/History.js';
import type { EvilRing, IntelGroups } from '../types/Identity.js';
import type { UsurperGameResponse, UsurperMove } from '../usurper/types.js';

export interface ApiErrorBody {
  error?: { code?: string; message?: string } | string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly path: string,
  ) {
    super(`${status} ${code} (${path}): ${message}`);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  session: SessionManager;
  logger: AgentLogger;
  maxRetries5xx?: number;
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly session: SessionManager;
  private readonly logger: AgentLogger;
  private readonly maxRetries5xx: number;

  constructor(opts: ApiClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/$/, '');
    this.session = opts.session;
    this.logger = opts.logger;
    this.maxRetries5xx = opts.maxRetries5xx ?? 3;
  }

  // ===== Phase 0 endpoints =====

  async whoAmI(): Promise<{ id: string; email: string | null } | null> {
    const res = await this.get<{ user: { id: string; email: string | null } | null }>('/api/auth/me');
    return res.user;
  }

  async getRoom(code: string): Promise<RoomDetailsResponse> {
    return this.get(`/api/rooms/${code}`);
  }

  async joinRoom(code: string): Promise<{ data: { is_rejoin: boolean; room_id: string } }> {
    return this.post(`/api/rooms/${code}/join`);
  }

  async getRole(code: string): Promise<RoleResponse> {
    return this.get(`/api/rooms/${code}/role`);
  }

  async confirmRole(code: string): Promise<unknown> {
    return this.post(`/api/rooms/${code}/confirm`);
  }

  async heartbeat(): Promise<unknown> {
    return this.post('/api/players/heartbeat');
  }

  // ===== Phase 1 endpoints =====

  /**
   * Lightweight pointer: which game (if any) is currently live for this room.
   * Cheaper than getGame(); cache the gameId once and call getGame() directly
   * on subsequent ticks.
   */
  async getRoomGame(code: string): Promise<GameLinkResponse> {
    return this.get(`/api/rooms/${code}/game`);
  }

  async getGame(gameId: string): Promise<GameStateResponse> {
    return this.get(`/api/games/${gameId}`);
  }

  /** The game as the table saw it: proposals, revealed votes, quests, the Lady. */
  async getHistory(gameId: string): Promise<GameHistory> {
    const res = await this.get<{ data: GameHistory }>(`/api/games/${gameId}/history`);
    return res.data;
  }

  async proposeTeam(gameId: string, teamMemberIds: string[]): Promise<unknown> {
    return this.post(`/api/games/${gameId}/propose`, { team_member_ids: teamMemberIds });
  }

  async submitVote(gameId: string, vote: 'approve' | 'reject'): Promise<unknown> {
    return this.post(`/api/games/${gameId}/vote`, { vote });
  }

  // ===== Phase 2 endpoints =====

  async submitQuestAction(gameId: string, action: 'success' | 'fail'): Promise<unknown> {
    return this.post(`/api/games/${gameId}/quest/action`, { action });
  }

  /**
   * Any player can call this; the server is idempotent (later callers get
   * a no-op while the first call advances the phase). We send it from any
   * agent in 'quest_result' phase — first one wins.
   */
  async continueQuest(gameId: string): Promise<unknown> {
    return this.post(`/api/games/${gameId}/continue`);
  }

  // ===== Phase 3 endpoints =====

  async ladyInvestigate(gameId: string, targetPlayerId: string): Promise<unknown> {
    return this.post(`/api/games/${gameId}/lady-investigate`, { target_player_id: targetPlayerId });
  }

  async assassinGuess(gameId: string, guessedPlayerId: string): Promise<unknown> {
    return this.post(`/api/games/${gameId}/assassin-guess`, { guessed_player_id: guessedPlayerId });
  }

  /** The Assassin chooses how to consult the evil team: once. */
  async assassinConsult(gameId: string, mode: 'poll' | 'talk'): Promise<unknown> {
    return this.post(`/api/games/${gameId}/assassin-consult`, { mode });
  }

  /** The Assassin, having chosen a talk, picks the teammate to talk with. */
  async assassinPickPartner(gameId: string, playerId: string): Promise<unknown> {
    return this.post(`/api/games/${gameId}/assassin-consult/partner`, { player_id: playerId });
  }

  /** An evil teammate answers the Assassin's poll. */
  async assassinPollVote(gameId: string, suspectId: string): Promise<unknown> {
    return this.post(`/api/games/${gameId}/assassin-consult/vote`, { suspect_id: suspectId });
  }

  async getMerlinQuiz(gameId: string): Promise<MerlinQuizStateResponse> {
    return this.get(`/api/games/${gameId}/merlin-quiz`);
  }

  /** Submit a quiz vote. `suspectedPlayerId = null` means "skip". */
  async submitMerlinQuiz(gameId: string, suspectedPlayerId: string | null): Promise<unknown> {
    return this.post(`/api/games/${gameId}/merlin-quiz`, { suspected_player_id: suspectedPlayerId });
  }

  // ===== Usurper =====

  /** The game as this bot may see it. */
  async getUsurperGame(gameId: string): Promise<UsurperGameResponse> {
    const res = await this.get<{ data: UsurperGameResponse }>(`/api/usurper/${gameId}`);
    return res.data;
  }

  /** A move the rules refuse (the game moved on) answers 409. */
  async usurperMove(gameId: string, move: UsurperMove): Promise<UsurperGameResponse> {
    const res = await this.post<{ data: UsurperGameResponse }>(`/api/usurper/${gameId}/action`, move);
    return res.data;
  }

  // ===== Internal HTTP helpers =====

  private async get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }

  private async post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }

  private async request<T>(method: string, path: string, body?: unknown, retryCount = 0): Promise<T> {
    const url = this.baseUrl + path;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.session.getAccessToken()}`,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let res: Response;
    try {
      res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch (err) {
      // Network error — retry as a 5xx-equivalent up to maxRetries5xx.
      if (retryCount < this.maxRetries5xx) {
        const backoff = 500 * Math.pow(3, retryCount);
        this.logger.warn(`network error on ${method} ${path}; retry in ${backoff}ms`, { error: (err as Error).message });
        await sleep(backoff);
        return this.request(method, path, body, retryCount + 1);
      }
      throw new ApiError(0, 'NETWORK_ERROR', (err as Error).message, path);
    }

    if (res.status === 401 && retryCount === 0) {
      // Maybe the JWT just expired — try refreshing and retry exactly once.
      this.logger.debug(`got 401 on ${path}; refreshing session and retrying`);
      await this.session.refreshNow();
      return this.request(method, path, body, retryCount + 1);
    }

    if (res.status >= 500 && retryCount < this.maxRetries5xx) {
      const backoff = 500 * Math.pow(3, retryCount);
      this.logger.warn(`${res.status} on ${method} ${path}; retry in ${backoff}ms`);
      await sleep(backoff);
      return this.request(method, path, body, retryCount + 1);
    }

    if (!res.ok) {
      let bodyText = '';
      let parsed: ApiErrorBody | null = null;
      try {
        bodyText = await res.text();
        parsed = bodyText ? (JSON.parse(bodyText) as ApiErrorBody) : null;
      } catch {
        // not JSON; bodyText holds raw
      }
      const errInfo = typeof parsed?.error === 'object' ? parsed.error : null;
      const code = errInfo?.code ?? 'UNKNOWN';
      const message = errInfo?.message ?? (typeof parsed?.error === 'string' ? parsed.error : bodyText || res.statusText);
      throw new ApiError(res.status, code, message, path);
    }

    const text = await res.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }
}

// ===== Response types (loose; only the fields the agent reads) =====

export interface RoomDetailsResponse {
  data: {
    room: {
      id: string;
      code: string;
      status: 'waiting' | 'roles_distributed' | 'started' | 'closed';
      expected_players: number;
      manager_id: string;
      /** The public role setup (the lobby's view; no dealt secrets). */
      role_config?: Record<string, unknown> | null;
    };
    players: Array<{
      id: string;
      display_name: string;
      is_manager: boolean;
      is_connected: boolean;
      is_bot?: boolean;
    }>;
    current_player: { id: string; display_name: string; is_manager: boolean };
    confirmations?: {
      total: number;
      confirmed: number;
      details?: Array<{ player_id: string; display_name: string; is_confirmed: boolean; in_room: boolean }>;
    };
  };
}

export interface RoleResponse {
  data: {
    role: 'good' | 'evil';
    special_role: string;
    role_name: string;
    role_description: string;
    is_confirmed: boolean;
    known_players?: string[];
    known_players_label?: string;
    hidden_evil_count?: number;
    has_lady_of_lake?: boolean;
    split_intel?: IntelGroups;
    oberon_split_intel?: IntelGroups;
    evil_ring_visibility?: EvilRing;
    has_decoy?: boolean;
    decoy_warning?: string;
  };
}

export interface GameLinkResponse {
  data: {
    has_game: boolean;
    game_id?: string;
    /** Which game the room plays; its game_id is of that game's table. */
    game_type?: 'avalon' | 'usurper';
    phase?: string;
    current_quest?: number;
    current_leader_id?: string;
  };
}

/**
 * GET /api/games/[gameId] — the canonical in-game observation.
 * We type only the fields the agent reads. Anything else is allowed via
 * the unknown sink; the server adds more over time and we don't want to
 * have to chase every addition.
 */
export interface GameStateResponse {
  data: {
    game: {
      id: string;
      room_id: string;
      phase: string;
      current_quest: number;
      current_leader_id: string;
      vote_track: number;
      in_intro_phase?: boolean;
      player_count: number;
      seating_order: string[];
    };
    players: Array<{
      id: string;
      display_name: string;
      seat_position: number;
      is_leader: boolean;
      is_on_team: boolean;
      has_voted: boolean;
      is_connected: boolean;
    }>;
    current_proposal: null | {
      id: string;
      leader_id: string;
      team_member_ids: string[];
      proposal_number: number;
    };
    quest_requirement: { size: number; fails_required: number };
    my_vote: 'approve' | 'reject' | null;
    am_team_member: boolean;
    can_submit_action: boolean;
    has_submitted_action: boolean;
    votes_submitted: number;
    total_players: number;
    actions_submitted: number;
    total_team_members: number;
    /** Populated when lady_of_lake is enabled on the room. */
    lady_of_lake: null | {
      enabled: boolean;
      holder_id: string | null;
      holder_display_name: string | null;
      investigated_player_ids: string[];
      previous_lady_holder_ids: string[];
      is_holder: boolean;
      can_investigate: boolean;
    };
    /** Populated when game.phase === 'assassin'. */
    assassin_phase: null | {
      assassin_id: string;
      assassin_display_name: string;
      can_guess: boolean;
      can_consult?: boolean;
      speaks_as?: 'assassin' | 'partner' | 'helper' | null;
      /** The Assassin's consultation with the evil team, as this caller may see it. */
      consult?: null | {
        mode: 'poll' | 'talk';
        duration_ms: number;
        remaining_ms: number;
        closed: boolean;
        poll: null | {
          voters_total: number;
          votes_in: number;
          can_vote: boolean;
          my_vote_id: string | null;
          candidate_ids: string[];
          results: null | Array<{ voter_id: string; voter_display_name: string; suspect_id: string; suspect_display_name: string }>;
        };
        talk: null | {
          partner_id: string | null;
          partner_display_name: string | null;
          can_pick: boolean;
          teammates: null | Array<{ id: string; display_name: string }>;
        };
      };
    };
    /** True iff THIS caller is the assassin (regardless of phase). */
    is_assassin: boolean;
  };
  current_user_id: string;
  player_role: 'good' | 'evil';
  special_role: string | null;
  room_code: string;
  is_manager: boolean;
}

/**
 * GET /api/games/[gameId]/merlin-quiz — quiz state. Only meaningful after
 * the game ends; before that, quiz_enabled may be true (Merlin was in the
 * game) but quiz_active may be false until the first vote lands.
 */
export interface MerlinQuizStateResponse {
  data: {
    quiz_enabled: boolean;
    quiz_active: boolean;
    quiz_complete: boolean;
    my_vote: string | null;
    has_voted: boolean;
    has_skipped: boolean;
    votes_submitted: number;
    total_players: number;
    connected_players: number;
    quiz_started_at: string | null;
    timeout_seconds: number;
  };
}
