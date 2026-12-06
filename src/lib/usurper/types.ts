/**
 * Usurper: the game's types.
 *
 * A council rules a kingdom whose throne stands empty. Each round one player is
 * the Regent, who names a Steward; the table votes on the pair; the pair then
 * passes one edict from the deck. Loyalists want Loyal edicts, Traitors want
 * Traitor edicts, and one Traitor is the Usurper, whom the Traitors try to
 * seat as Steward late in the game.
 *
 * The whole game is one value (UsurperState), stored as JSON on the game's row.
 * Only the server reads it: each player is sent their own view (UsurperView).
 */

export type Edict = 'loyal' | 'traitor';

export type UsurperRole = 'loyalist' | 'traitor' | 'usurper';

/** What an Inquiry shows: the Usurper reads as a Traitor */
export type Allegiance = 'loyal' | 'traitor';

export type Ballot = 'aye' | 'nay';

export type UsurperTeam = 'loyalists' | 'traitors';

/** What a Traitor edict lets the Regent do, by its place on the track */
export type Power = 'inquiry' | 'appointment' | 'foresight' | 'execution';

export type UsurperPhase =
  | 'nomination' // the Regent names a Steward
  | 'election' // everyone alive votes on the pair
  | 'regent_discard' // the Regent holds 3 edicts and throws one away
  | 'steward_enact' // the Steward holds 2 edicts and passes one
  | 'veto' // the Steward asked to veto; the Regent answers
  | 'power' // the Regent uses the power the edict gave
  | 'game_over';

export type UsurperWinReason =
  | 'loyal_edicts' // 5 Loyal edicts passed
  | 'usurper_executed'
  | 'traitor_edicts' // 6 Traitor edicts passed
  | 'usurper_crowned'; // the Usurper was elected Steward after the 3rd Traitor edict

/** A whole number from 0 up to, not including, n */
export type RandomInt = (n: number) => number;

export interface Government {
  regentId: string;
  stewardId: string;
}

export interface ElectionResult extends Government {
  ballots: Record<string, Ballot>;
  passed: boolean;
}

/** What happened, in order. Everything here is public to the table. */
export type LogEntry =
  | { type: 'nominated'; round: number; regentId: string; stewardId: string }
  | ({ type: 'election'; round: number } & ElectionResult)
  | { type: 'not_usurper'; round: number; playerId: string }
  | {
      type: 'enacted';
      round: number;
      edict: Edict;
      /** 'unrest': three governments failed in a row and the top edict passed by itself */
      by: 'government' | 'unrest';
      regentId: string | null;
      stewardId: string | null;
    }
  | { type: 'veto_asked'; round: number; stewardId: string }
  | { type: 'veto_refused'; round: number; regentId: string }
  | { type: 'vetoed'; round: number; regentId: string; stewardId: string }
  | { type: 'reshuffled'; round: number }
  | { type: 'inquiry'; round: number; regentId: string; targetId: string }
  | { type: 'appointment'; round: number; regentId: string; targetId: string }
  | { type: 'foresight'; round: number; regentId: string }
  | { type: 'execution'; round: number; regentId: string; targetId: string }
  | { type: 'game_over'; round: number; winner: UsurperTeam; reason: UsurperWinReason };

export interface UsurperState {
  /** Player ids around the table, clockwise */
  seating: string[];
  roles: Record<string, UsurperRole>;
  /** Executed players: they don't vote, act or hold office */
  dead: string[];
  /** The draw pile; [0] is the top */
  deck: Edict[];
  discard: Edict[];
  loyalEnacted: number;
  traitorEnacted: number;
  /** Governments that failed in a row since the last edict passed (0-2; the third passes an edict) */
  unrest: number;
  round: number;
  phase: UsurperPhase;
  /**
   * The seat the regency's rotation has reached. A Regent named by Appointment
   * doesn't move it, so the rotation resumes to the left of the Regent who
   * made the appointment.
   */
  rotationSeat: number;
  regentId: string;
  /** The nominee during the election; the Steward once elected */
  stewardId: string | null;
  ballots: Record<string, Ballot>;
  /** The last pair that won its vote, for term limits. Cleared when unrest passes an edict. */
  lastGovernment: Government | null;
  /** The edicts in play this session: the Regent's 3, then the Steward's 2 */
  hand: Edict[];
  /** The Regent refused a veto this session: the Steward must pass an edict */
  vetoRefused: boolean;
  /** The power waiting for the Regent, in the 'power' phase */
  power: Power | null;
  /** Each Inquiry and what it showed. Only its Regent may see the result. */
  inquiries: Array<{ regentId: string; targetId: string; allegiance: Allegiance }>;
  /** Players the table knows are not the Usurper: elected Steward after the 3rd Traitor edict, or executed */
  notUsurper: string[];
  lastElection: ElectionResult | null;
  log: LogEntry[];
  winner: UsurperTeam | null;
  winReason: UsurperWinReason | null;
}

export type UsurperAction =
  | { type: 'nominate'; targetId: string }
  | { type: 'vote'; ballot: Ballot }
  /** The Regent throws away one of the 3 edicts, by its place in the hand */
  | { type: 'discard'; index: number }
  /** The Steward passes one of the 2 edicts, by its place in the hand */
  | { type: 'enact'; index: number }
  | { type: 'ask_veto' }
  | { type: 'answer_veto'; accept: boolean }
  /** Inquiry, Appointment and Execution name a player; Foresight names none */
  | { type: 'use_power'; targetId?: string };

// ============================================
// What one player is sent
// ============================================

export interface UsurperViewPlayer {
  id: string;
  display_name: string;
  /** 1-based, clockwise */
  seat: number;
  alive: boolean;
  is_regent: boolean;
  /** Nominee during the election, Steward afterwards */
  is_steward: boolean;
  has_voted: boolean;
  /** The table knows this player is not the Usurper */
  not_usurper: boolean;
  /** Has been the subject of an Inquiry (nobody is looked at twice) */
  inquired: boolean;
  is_connected: boolean;
  /** Their role, when this viewer may know it: their own, their fellow Traitors', everyone's at the end */
  role: UsurperRole | null;
}

export interface UsurperView {
  phase: UsurperPhase;
  round: number;
  player_count: number;
  players: UsurperViewPlayer[];
  me: {
    id: string;
    role: UsurperRole;
    alive: boolean;
  };
  board: {
    loyal: number;
    traitor: number;
    unrest: number;
    deck_count: number;
    discard_count: number;
    /** The power on each of the 6 Traitor slots at this table size; the 6th is the Traitors' win */
    powers: Array<Power | null>;
    veto_unlocked: boolean;
  };
  regent_id: string;
  steward_id: string | null;
  /** Players the Regent may name as Steward now (nomination phase) */
  eligible_steward_ids: string[];
  /** Players the Regent may name for the waiting power */
  power_target_ids: string[];
  power: Power | null;
  my_ballot: Ballot | null;
  ballots_cast: number;
  ballots_needed: number;
  last_election: ElectionResult | null;
  /** The edicts this viewer holds or may look at right now; null for everyone else */
  hand: Edict[] | null;
  can_ask_veto: boolean;
  veto_refused: boolean;
  /** The top 3 of the deck, for the Regent using Foresight */
  foresight: Edict[] | null;
  /** The results of this viewer's own Inquiries */
  my_inquiries: Array<{ target_id: string; allegiance: Allegiance }>;
  log: LogEntry[];
  winner: UsurperTeam | null;
  win_reason: UsurperWinReason | 'abandoned' | null;
}

// ============================================
// The API
// ============================================

/** GET /api/usurper/[gameId], and what a move answers with */
export interface UsurperGameResponse {
  game_id: string;
  room_code: string | null;
  is_manager: boolean;
  /** Goes up by one with every move */
  version: number;
  ended_at: string | null;
  view: UsurperView;
  /** Play again: the room opened for the next game, once there is one */
  next_room: {
    code: string;
    status: 'waiting' | 'roles_distributed' | 'started' | 'closed';
    /** Whether the caller is a member of it */
    is_member: boolean;
  } | null;
}

/** The broadcast channel that tells a game's screens to fetch it again; it carries no game data */
export function usurperChannelName(gameId: string): string {
  return `usurper:${gameId}`;
}

export const USURPER_CHANGED_EVENT = 'changed';
