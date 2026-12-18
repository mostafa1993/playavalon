/**
 * The Assassin's consultation with the evil team.
 *
 * When good wins three quests, the Assassin alone decides who Merlin is.
 * Before striking, the Assassin may consult the other evil players once, one
 * way or the other:
 *   - a poll: every other evil player answers "who is Merlin?"; it closes when
 *     all have answered or after POLL_SECONDS, and the Assassin then sees who
 *     suggested whom;
 *   - a talk: for TALK_SECONDS from the choice, the Assassin may pick one evil
 *     teammate (once), whose microphone opens; the two talk until the time is up.
 * Or neither: the Assassin can strike at any time.
 *
 * Teammates are all the other evil players, seen by the Assassin or not
 * (Oberon too). By consulting, the Assassin learns their names, never their
 * special roles.
 *
 * Through the whole assassin phase every microphone is closed but the
 * Assassin's, the picked teammate's while the talk runs, and a table helper's
 * (TABLE_HELPER_USERNAMES). Each browser applies that from `speaksAs`.
 *
 * The server keeps the consultation (migration 035) and its clocks; these are
 * its rules, with no database in them.
 */

import { ERROR_CODES, type ErrorCode } from '@/lib/utils/constants';
import type {
  AssassinConsultMode,
  AssassinConsultState,
  AssassinPhaseSpeaker,
  Game,
} from '@/types/game';

export const POLL_SECONDS = 30;
export const TALK_SECONDS = 50;

/** The consultation as the database holds it. */
export interface ConsultRecord {
  mode: AssassinConsultMode | null;
  /** When the way was chosen, in ms since the epoch. */
  startedAt: number | null;
  partnerId: string | null;
  votes: ReadonlyArray<{ voter_id: string; suspect_id: string }>;
}

/** Who is who, for the consultation. */
export interface ConsultCast {
  assassinId: string;
  /** Every evil player but the Assassin, in seating order. */
  teammateIds: readonly string[];
  /** Every player of the game, in seating order. */
  playerIds: readonly string[];
}

/** A move the rules refuse, as the API answers it. */
export interface ConsultRefusal {
  code: ErrorCode;
  message: string;
  status: number;
}

/** The cast from the room's dealt roles; null in a game with no Assassin. */
export function consultCast(
  roles: ReadonlyArray<{ player_id: string; role: string; special_role: string | null }>,
  seatingOrder: readonly string[]
): ConsultCast | null {
  const assassin = roles.find((r) => r.special_role === 'assassin');
  if (!assassin) return null;
  const evil = new Set(roles.filter((r) => r.role === 'evil').map((r) => r.player_id));
  return {
    assassinId: assassin.player_id,
    teammateIds: seatingOrder.filter((id) => evil.has(id) && id !== assassin.player_id),
    playerIds: seatingOrder,
  };
}

/** The consultation of a game row, with the poll's answers. */
export function consultRecord(
  game: Pick<Game, 'assassin_consult_mode' | 'assassin_consult_started_at' | 'assassin_consult_partner_id'>,
  votes: ConsultRecord['votes']
): ConsultRecord {
  return {
    mode: game.assassin_consult_mode ?? null,
    startedAt: game.assassin_consult_started_at ? Date.parse(game.assassin_consult_started_at) : null,
    partnerId: game.assassin_consult_partner_id ?? null,
    votes,
  };
}

export function consultDurationMs(mode: AssassinConsultMode): number {
  return (mode === 'poll' ? POLL_SECONDS : TALK_SECONDS) * 1000;
}

/** What is left of the countdown; 0 with no consultation, and once the time is up. */
export function consultRemainingMs(record: ConsultRecord, now: number): number {
  if (!record.mode || record.startedAt === null) return 0;
  return Math.max(0, record.startedAt + consultDurationMs(record.mode) - now);
}

/** The teammates' answers (an answer from anyone else doesn't count), in seating order. */
function teammateVotes(record: ConsultRecord, cast: ConsultCast): Array<{ voter_id: string; suspect_id: string }> {
  return cast.teammateIds.flatMap((id) => {
    const vote = record.votes.find((v) => v.voter_id === id);
    return vote ? [vote] : [];
  });
}

/** Over: the time is up, or (a poll) every teammate has answered. */
export function consultClosed(record: ConsultRecord, cast: ConsultCast, now: number): boolean {
  if (!record.mode || record.startedAt === null) return false;
  if (consultRemainingMs(record, now) <= 0) return true;
  return record.mode === 'poll' && teammateVotes(record, cast).length >= cast.teammateIds.length;
}

/** Whom a teammate may name in the poll: every player but themselves and the Assassin. */
export function pollCandidateIds(cast: ConsultCast, voterId: string): string[] {
  return cast.playerIds.filter((id) => id !== voterId && id !== cast.assassinId);
}

/** The Assassin, before consulting, with a teammate to consult. */
export function canChooseConsult(record: ConsultRecord, cast: ConsultCast, userId: string): boolean {
  return userId === cast.assassinId && record.mode === null && cast.teammateIds.length > 0;
}

const refuse = (code: ErrorCode, message: string, status: number): ConsultRefusal => ({ code, message, status });

/** The Assassin chooses a poll or a talk: once. null: allowed. */
export function checkChooseConsult(
  record: ConsultRecord,
  cast: ConsultCast,
  userId: string,
  mode: unknown
): ConsultRefusal | null {
  if (mode !== 'poll' && mode !== 'talk') {
    return refuse(ERROR_CODES.INVALID_REQUEST, "mode must be 'poll' or 'talk'", 400);
  }
  if (userId !== cast.assassinId) {
    return refuse(ERROR_CODES.NOT_ASSASSIN, 'Only the Assassin can consult the evil team', 403);
  }
  if (record.mode !== null) {
    return refuse(ERROR_CODES.CONSULT_ALREADY_CHOSEN, 'The Assassin has already consulted the evil team', 409);
  }
  if (cast.teammateIds.length === 0) {
    return refuse(ERROR_CODES.INVALID_REQUEST, 'There is no evil teammate to consult', 400);
  }
  return null;
}

/** The Assassin picks the teammate to talk with: once, while the talk's time runs. null: allowed. */
export function checkPickPartner(
  record: ConsultRecord,
  cast: ConsultCast,
  userId: string,
  targetId: unknown,
  now: number
): ConsultRefusal | null {
  if (userId !== cast.assassinId) {
    return refuse(ERROR_CODES.NOT_ASSASSIN, 'Only the Assassin can pick a teammate to talk with', 403);
  }
  if (record.mode !== 'talk') {
    return refuse(ERROR_CODES.CONSULT_NOT_OPEN, 'The Assassin has not chosen a talk', 409);
  }
  if (record.partnerId !== null) {
    return refuse(ERROR_CODES.CONSULT_ALREADY_CHOSEN, 'A teammate is already picked', 409);
  }
  if (consultClosed(record, cast, now)) {
    return refuse(ERROR_CODES.CONSULT_CLOSED, 'The time to talk is over', 409);
  }
  if (typeof targetId !== 'string' || !cast.teammateIds.includes(targetId)) {
    return refuse(ERROR_CODES.INVALID_TARGET, 'Pick one of your evil teammates', 400);
  }
  return null;
}

/** An evil teammate answers the poll: once, while it is open. null: allowed. */
export function checkPollVote(
  record: ConsultRecord,
  cast: ConsultCast,
  userId: string,
  suspectId: unknown,
  now: number
): ConsultRefusal | null {
  if (record.mode !== 'poll') {
    return refuse(ERROR_CODES.CONSULT_NOT_OPEN, 'The Assassin has not opened a poll', 409);
  }
  if (!cast.teammateIds.includes(userId)) {
    return refuse(ERROR_CODES.NOT_A_TEAMMATE, 'The poll is not for you', 403);
  }
  if (record.votes.some((v) => v.voter_id === userId)) {
    return refuse(ERROR_CODES.ALREADY_ANSWERED, 'You have already answered the poll', 409);
  }
  if (consultClosed(record, cast, now)) {
    return refuse(ERROR_CODES.CONSULT_CLOSED, 'The poll is closed', 409);
  }
  if (typeof suspectId !== 'string' || !pollCandidateIds(cast, userId).includes(suspectId)) {
    return refuse(ERROR_CODES.INVALID_TARGET, 'Name another player, not yourself or the Assassin', 400);
  }
  return null;
}

/**
 * Why a player's microphone is open in the assassin phase; null: muted. The
 * Assassin always; the picked teammate while the talk runs; a table helper.
 */
export function speaksAs(
  record: ConsultRecord,
  cast: ConsultCast,
  userId: string,
  now: number,
  isHelper: boolean
): AssassinPhaseSpeaker | null {
  if (userId === cast.assassinId) return 'assassin';
  if (record.mode === 'talk' && record.partnerId === userId && !consultClosed(record, cast, now)) return 'partner';
  return isHelper ? 'helper' : null;
}

/**
 * Whether a browser leaves its player's microphone open in the assassin
 * phase, from what the server said (`speaksAs`) and its own countdown: the
 * picked teammate's closes the moment the talk's time is up, without waiting
 * for the next answer from the server.
 */
export function microphoneOpen(speaks: AssassinPhaseSpeaker | null, countdownRunning: boolean): boolean {
  if (speaks === 'partner') return countdownRunning;
  return speaks !== null;
}

/** The countdown ring's colour by the share of time left, as the speaking timer's. */
export function countdownColor(shareLeft: number): 'green' | 'yellow' | 'red' {
  if (shareLeft > 0.4) return 'green';
  return shareLeft > 0.2 ? 'yellow' : 'red';
}

/**
 * The consultation as one player may see it; null until a way is chosen.
 * Everyone: the way, the countdown, how many answers are in, who is being
 * talked to. A teammate: whether they may answer, their own answer, whom they
 * may name. The Assassin only: the teammates to pick from (while picking) and
 * the poll's answers (once it is closed).
 */
export function consultView(
  record: ConsultRecord,
  cast: ConsultCast,
  viewerId: string,
  now: number,
  nameOf: (playerId: string) => string
): AssassinConsultState | null {
  if (!record.mode || record.startedAt === null) return null;
  const closed = consultClosed(record, cast, now);
  const isAssassin = viewerId === cast.assassinId;
  const state: AssassinConsultState = {
    mode: record.mode,
    duration_ms: consultDurationMs(record.mode),
    remaining_ms: closed ? 0 : consultRemainingMs(record, now),
    closed,
    poll: null,
    talk: null,
  };

  if (record.mode === 'poll') {
    const votes = teammateVotes(record, cast);
    const isTeammate = cast.teammateIds.includes(viewerId);
    const mine = votes.find((v) => v.voter_id === viewerId) ?? null;
    state.poll = {
      voters_total: cast.teammateIds.length,
      votes_in: votes.length,
      can_vote: isTeammate && !mine && !closed,
      my_vote_id: mine ? mine.suspect_id : null,
      candidate_ids: isTeammate ? pollCandidateIds(cast, viewerId) : [],
      results:
        isAssassin && closed
          ? votes.map((v) => ({
              voter_id: v.voter_id,
              voter_display_name: nameOf(v.voter_id),
              suspect_id: v.suspect_id,
              suspect_display_name: nameOf(v.suspect_id),
            }))
          : null,
    };
  } else {
    const picking = isAssassin && record.partnerId === null && !closed;
    state.talk = {
      partner_id: record.partnerId,
      partner_display_name: record.partnerId ? nameOf(record.partnerId) : null,
      can_pick: picking,
      teammates: picking ? cast.teammateIds.map((id) => ({ id, display_name: nameOf(id) })) : null,
    };
  }
  return state;
}

/**
 * Whether a username is a table helper: named in the server's
 * TABLE_HELPER_USERNAMES (comma-separated, case ignored). A helper's
 * microphone stays open through the assassin phase, to tell players who are
 * stuck what to do.
 */
export function isTableHelper(username: string | null | undefined, setting: string | undefined): boolean {
  if (!username || !setting) return false;
  const name = username.trim().toLowerCase();
  return setting
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .includes(name);
}
