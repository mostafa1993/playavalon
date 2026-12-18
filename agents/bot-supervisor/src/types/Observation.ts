/**
 * Observation — the structured snapshot the Brain reads on every tick.
 *
 * Combines:
 *   - Room state from GET /api/rooms/[code]    (pre-game lobby)
 *   - Game state from GET /api/games/[gameId] (when game.has_game is true)
 *
 * Phase 0 only needs the pre-game half. The post-game shape is sketched so
 * the type is stable from day one; later phases populate the rest.
 */

import type { Role, SpecialRole } from './Identity.js';

export type RoomStatus = 'waiting' | 'roles_distributed' | 'started' | 'closed';

export type GamePhase =
  | 'team_building'
  | 'voting'
  | 'quest'
  | 'quest_result'
  | 'lady_of_lake'
  | 'assassin'
  | 'game_over';

export interface PlayerObservation {
  id: string;
  display_name: string;
  is_manager: boolean;
  is_leader?: boolean;
  is_connected: boolean;
  /** A bot's seat (the room's lobby view). */
  is_bot?: boolean;
}

export interface RoomObservation {
  code: string;
  status: RoomStatus;
  expected_players: number;
  manager_id: string;
  /** True if THIS agent's role is confirmed (pre-game only). */
  is_confirmed: boolean;
  players: PlayerObservation[];
  /** True once the room transitions to roles_distributed. */
  roles_distributed: boolean;
  /** The public role setup (the lobby's view, no dealt secrets); null if absent. */
  role_config: Record<string, unknown> | null;
}

export interface GameObservation {
  game_id: string;
  phase: GamePhase;
  current_quest: number;
  current_leader_id: string;
  /** Number of consecutive rejected proposals in the current quest (0-4).
   *  When it would hit 5, evil wins automatically — Brain MUST always
   *  approve when vote_track === 4 (covered in voting.ts). */
  vote_track: number;
  in_intro_phase: boolean;
  /** Required team size for the current quest (and required fails). */
  quest_requirement: { size: number; fails_required: number };
  /** Players list (with is_leader / is_on_team / has_voted flags). Empty
   *  in pre-game / not-yet-started states. */
  players: Array<{
    id: string;
    display_name: string;
    seat_position: number;
    is_leader: boolean;
    is_on_team: boolean;
    has_voted: boolean;
    is_connected: boolean;
  }>;
  /** Active team proposal (null if no proposal yet or not in voting phase). */
  current_proposal: null | {
    id: string;
    leader_id: string;
    team_member_ids: string[];
    proposal_number: number;
  };
  /** This agent's own vote on the current proposal, if cast. */
  my_vote: 'approve' | 'reject' | null;
  am_team_member: boolean;
  has_voted: boolean;
  has_submitted_action: boolean;
  votes_submitted: number;
  actions_submitted: number;
  total_team_members: number;
  /** Lady of the Lake state if the room enabled it. */
  lady_of_lake: null | {
    holder_id: string | null;
    investigated_player_ids: string[];
    /** Players who held the Lady before: the game refuses them as targets too. */
    previous_lady_holder_ids: string[];
    is_holder: boolean;
    can_investigate: boolean;
  };
  /** Assassin phase state — only populated during phase === 'assassin'. */
  assassin_phase: null | {
    assassin_id: string;
    can_guess: boolean;
    /** THIS agent is the Assassin and hasn't consulted the evil team yet: it may open a poll or a talk. */
    can_consult: boolean;
    /** Why this agent may speak in the phase: the Assassin, or the teammate picked for the talk (while it runs). */
    speaks_as: 'assassin' | 'partner' | 'helper' | null;
    /** The Assassin's consultation with the evil team, as this agent may see it; null until a way is chosen. */
    consult: ConsultObservation | null;
  };
  /** True iff THIS agent is the assassin (regardless of current phase). */
  is_assassin: boolean;
}

/**
 * The Assassin's consultation with the evil team before the strike (the app's
 * src/lib/domain/assassin-consult.ts): a 30-second poll of the other evil
 * players, or a 50-second talk with one of them. Chosen once.
 */
export interface ConsultObservation {
  mode: 'poll' | 'talk';
  /** What was left of its countdown when the server answered. */
  remaining_ms: number;
  /** Over: the poll's answers are all in or its time is up; the talk's time is up. */
  closed: boolean;
  poll: null | {
    voters_total: number;
    votes_in: number;
    /** THIS agent is an evil teammate who hasn't answered, and the poll is open. */
    can_vote: boolean;
    /** Whom this agent may name. */
    candidate_ids: string[];
    /** The Assassin only, once the poll is closed: who suggested whom. */
    results: Array<{ voter_id: string; suspect_id: string }> | null;
  };
  talk: null | {
    partner_id: string | null;
    /** THIS agent is the Assassin and may still pick the teammate to talk with. */
    can_pick: boolean;
    /** The Assassin only, while picking: the evil teammates. */
    teammates: Array<{ id: string; display_name: string }> | null;
  };
}

/**
 * Merlin Quiz state — separate fetch on /api/games/[gameId]/merlin-quiz,
 * only relevant after game ends. Cached by Observer when game.phase = game_over.
 */
export interface MerlinQuizObservation {
  enabled: boolean;
  active: boolean;
  complete: boolean;
  has_voted: boolean;
  has_skipped: boolean;
}

export interface Observation {
  /** Always present once the agent has joined the room. */
  room: RoomObservation;
  /** Present only after the game has been created (status === 'started' or game exists). */
  game?: GameObservation;
  /** Merlin quiz state — populated only when game.phase === 'game_over' AND
   *  quiz_enabled is true (i.e., Merlin was in the game). */
  merlin_quiz?: MerlinQuizObservation;
  /** Convenience snapshots so Brain doesn't need to look up its own row. */
  self: {
    role?: Role;
    special_role?: SpecialRole;
    is_in_room: boolean;
    is_leader: boolean;
  };
  /** Monotonic counter of how many times Observer has fetched. Useful for debug logging. */
  tick: number;
  /** When this snapshot was taken. */
  fetched_at: Date;
}
