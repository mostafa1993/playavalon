/**
 * Usurper, as a bot sees it: the parts of the app's view of a game
 * (GET /api/usurper/[gameId], src/lib/usurper/types.ts in the app) that the
 * bot reads, and the moves it can send back. The app sends more; the bot
 * needs only these.
 */

export type Edict = 'loyal' | 'traitor';
export type UsurperRole = 'loyalist' | 'traitor' | 'usurper';
export type Ballot = 'aye' | 'nay';
export type Power = 'inquiry' | 'appointment' | 'foresight' | 'execution';

export type UsurperPhase =
  | 'nomination'
  | 'election'
  | 'regent_discard'
  | 'steward_enact'
  | 'veto'
  | 'power'
  | 'game_over';

/**
 * One entry of the public log, with the fields the bot reads: those of an
 * edict passing (type 'enacted'). Other entries have other fields.
 */
export interface LogEntry {
  type: string;
  round: number;
  edict?: Edict;
  /** 'unrest': three governments failed in a row and the top edict passed by itself */
  by?: 'government' | 'unrest';
  regentId?: string | null;
  stewardId?: string | null;
}

export interface UsurperViewPlayer {
  id: string;
  display_name: string;
  alive: boolean;
  /** The table knows this player is not the Usurper */
  not_usurper: boolean;
  /** Their role, when this bot may know it: its own, its fellow Traitors' */
  role: UsurperRole | null;
}

export interface UsurperView {
  phase: UsurperPhase;
  round: number;
  players: UsurperViewPlayer[];
  me: { id: string; role: UsurperRole; alive: boolean };
  board: { loyal: number; traitor: number; unrest: number };
  regent_id: string;
  steward_id: string | null;
  eligible_steward_ids: string[];
  power_target_ids: string[];
  power: Power | null;
  my_ballot: Ballot | null;
  /** The edicts the bot holds now; null when it holds none */
  hand: Edict[] | null;
  can_ask_veto: boolean;
  my_inquiries: Array<{ target_id: string; allegiance: 'loyal' | 'traitor' }>;
  log: LogEntry[];
}

export interface UsurperGameResponse {
  game_id: string;
  version: number;
  ended_at: string | null;
  view: UsurperView;
}

export type UsurperMove =
  | { type: 'nominate'; targetId: string }
  | { type: 'vote'; ballot: Ballot }
  | { type: 'discard'; index: number }
  | { type: 'enact'; index: number }
  | { type: 'ask_veto' }
  | { type: 'answer_veto'; accept: boolean }
  | { type: 'use_power'; targetId?: string };
