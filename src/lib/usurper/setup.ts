/**
 * Usurper: the table sizes, the deck and the Traitor track.
 */

import type { Edict, Power, RandomInt, UsurperRole } from './types';

export const USURPER_MIN_PLAYERS = 5;
export const USURPER_MAX_PLAYERS = 10;

export const LOYAL_EDICTS_IN_DECK = 6;
export const TRAITOR_EDICTS_IN_DECK = 11;

export const LOYAL_EDICTS_TO_WIN = 5;
export const TRAITOR_EDICTS_TO_WIN = 6;

/** From this many Traitor edicts on, electing the Usurper as Steward wins the game for the Traitors */
export const USURPER_CROWN_THRESHOLD = 3;

/** From this many Traitor edicts on, the Steward may ask for a veto */
export const VETO_THRESHOLD = 5;

/** Governments that may fail in a row before an edict passes by itself */
export const UNREST_LIMIT = 3;

/** With this many players alive or fewer, only the last Steward is barred from the next government */
export const SMALL_TABLE = 5;

/** Traitors beside the Usurper, by table size */
const TRAITOR_COUNT: Record<number, number> = { 5: 1, 6: 1, 7: 2, 8: 2, 9: 3, 10: 3 };

export function isValidPlayerCount(count: number): boolean {
  return Number.isInteger(count) && count >= USURPER_MIN_PLAYERS && count <= USURPER_MAX_PLAYERS;
}

export function roleCounts(playerCount: number): { loyalists: number; traitors: number; usurper: 1 } {
  if (!isValidPlayerCount(playerCount)) {
    throw new Error(`Usurper is for ${USURPER_MIN_PLAYERS}-${USURPER_MAX_PLAYERS} players, not ${playerCount}`);
  }
  const traitors = TRAITOR_COUNT[playerCount];
  return { loyalists: playerCount - traitors - 1, traitors, usurper: 1 };
}

/**
 * At 5 and 6 players the Usurper and the one Traitor know each other. From 7
 * the Traitors know each other and the Usurper, who knows nobody.
 */
export function usurperKnowsTraitors(playerCount: number): boolean {
  return playerCount <= 6;
}

/**
 * The power each Traitor edict gives, by how many are then on the track (1-5).
 * The 6th ends the game.
 */
const TRACKS: Array<{ upTo: number; powers: Array<Power | null> }> = [
  { upTo: 6, powers: [null, null, 'foresight', 'execution', 'execution'] },
  { upTo: 8, powers: [null, 'inquiry', 'appointment', 'execution', 'execution'] },
  { upTo: 10, powers: ['inquiry', 'inquiry', 'appointment', 'execution', 'execution'] },
];

/** The 6 slots of the Traitor track at this table size (the last is always null: the game ends there) */
export function traitorTrack(playerCount: number): Array<Power | null> {
  const track = TRACKS.find((t) => playerCount <= t.upTo);
  if (!track || !isValidPlayerCount(playerCount)) {
    throw new Error(`No Traitor track for ${playerCount} players`);
  }
  return [...track.powers, null];
}

/** The power the nth Traitor edict gives (n from 1), or null */
export function powerForTraitorEdict(playerCount: number, n: number): Power | null {
  return traitorTrack(playerCount)[n - 1] ?? null;
}

/** A new array in random order (Fisher-Yates) */
export function shuffle<T>(items: T[], randomInt: RandomInt): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function newDeck(randomInt: RandomInt): Edict[] {
  const edicts: Edict[] = [
    ...Array<Edict>(LOYAL_EDICTS_IN_DECK).fill('loyal'),
    ...Array<Edict>(TRAITOR_EDICTS_IN_DECK).fill('traitor'),
  ];
  return shuffle(edicts, randomInt);
}

/** One role per player, dealt at random */
export function dealRoles(playerIds: string[], randomInt: RandomInt): Record<string, UsurperRole> {
  const counts = roleCounts(playerIds.length);
  const roles: UsurperRole[] = [
    'usurper',
    ...Array<UsurperRole>(counts.traitors).fill('traitor'),
    ...Array<UsurperRole>(counts.loyalists).fill('loyalist'),
  ];
  const dealt = shuffle(roles, randomInt);
  return Object.fromEntries(playerIds.map((id, i) => [id, dealt[i]]));
}
