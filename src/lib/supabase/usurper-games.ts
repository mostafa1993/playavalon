/**
 * Usurper game database queries.
 *
 * A game is one row; its `state` is the whole game. A move is written with
 * saveMove, which succeeds only onto the version the move was computed from.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { UsurperState, UsurperTeam, UsurperWinReason } from '@/lib/usurper/types';

export interface UsurperGame {
  id: string;
  room_id: string;
  player_count: number;
  /** Everyone dealt into the game, clockwise. Never changes. */
  seating_order: string[];
  state: UsurperState;
  version: number;
  winner: UsurperTeam | null;
  /** 'abandoned': the room closed mid-game */
  win_reason: UsurperWinReason | 'abandoned' | null;
  next_room_id: string | null;
  created_at: string;
  updated_at: string;
  ended_at: string | null;
}

/** Postgres: a unique constraint was violated */
const UNIQUE_VIOLATION = '23505';

export async function getUsurperGameById(
  client: SupabaseClient,
  gameId: string
): Promise<UsurperGame | null> {
  const { data, error } = await client
    .from('usurper_games')
    .select('*')
    .eq('id', gameId)
    .maybeSingle();

  if (error) {
    // Not a uuid: no such game
    if (error.code === '22P02') return null;
    throw error;
  }
  return data as UsurperGame | null;
}

export async function getUsurperGameByRoomId(
  client: SupabaseClient,
  roomId: string
): Promise<UsurperGame | null> {
  const { data, error } = await client
    .from('usurper_games')
    .select('*')
    .eq('room_id', roomId)
    .maybeSingle();

  if (error) throw error;
  return data as UsurperGame | null;
}

/**
 * Create a room's game. Null when the room already has one (two starts at once).
 */
export async function createUsurperGame(
  client: SupabaseClient,
  roomId: string,
  state: UsurperState
): Promise<UsurperGame | null> {
  const { data, error } = await client
    .from('usurper_games')
    .insert({
      room_id: roomId,
      player_count: state.seating.length,
      seating_order: state.seating,
      state,
    })
    .select()
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) return null;
    throw error;
  }
  return data as UsurperGame;
}

/**
 * Write the game after a move. False when another move was written first: the
 * caller reads the game again and replays its move on it.
 */
export async function saveMove(
  client: SupabaseClient,
  game: UsurperGame,
  state: UsurperState
): Promise<boolean> {
  const over = state.phase === 'game_over';
  const { data, error } = await client
    .from('usurper_games')
    .update({
      state,
      version: game.version + 1,
      ...(over
        ? { winner: state.winner, win_reason: state.winReason, ended_at: new Date().toISOString() }
        : {}),
    })
    .eq('id', game.id)
    .eq('version', game.version)
    .is('ended_at', null)
    .select('id');

  if (error) throw error;
  return (data ?? []).length > 0;
}

/**
 * Point a finished game at the room opened for its next game. False when it
 * already points at one.
 */
export async function linkNextRoom(
  client: SupabaseClient,
  gameId: string,
  roomId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('usurper_games')
    .update({ next_room_id: roomId })
    .eq('id', gameId)
    .is('next_room_id', null)
    .select('id');

  if (error) throw error;
  return (data ?? []).length > 0;
}
