/**
 * Usurper: starting a room's game.
 *
 * There is no role distribution step in the lobby: the manager starts the full
 * room, the game is dealt, and each player sees their role on the game screen.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { createUsurperGame, type UsurperGame } from '@/lib/supabase/usurper-games';
import { getRoomMembers } from '@/lib/supabase/rooms';
import { ERROR_CODES } from '@/lib/utils/constants';
import { ApiError } from '@/lib/utils/errors';
import type { UsurperRoom } from '@/types/database';
import { createGame } from './engine';
import { secureRandomInt } from './random';

/**
 * Start a waiting, full room's game. Throws an ApiError when the room isn't
 * waiting (409) or isn't full (409).
 */
export async function startUsurperGame(
  client: SupabaseClient,
  room: UsurperRoom
): Promise<UsurperGame> {
  if (room.status !== 'waiting') {
    throw new ApiError(ERROR_CODES.ALREADY_STARTED, 'Game has already started', 409);
  }

  const members = await getRoomMembers(client, room.id);
  if (members.length !== room.expected_players) {
    throw new ApiError(ERROR_CODES.ROOM_NOT_FULL, 'Room must be full to start the game', 409);
  }

  // Take the room out of 'waiting' first, and only if it still waits: of two
  // starts at once one gets the room, and nobody joins or leaves a started room
  // through the lobby.
  const { data: claimed, error: claimError } = await client
    .from('rooms')
    .update({ status: 'started', last_activity_at: new Date().toISOString() })
    .eq('id', room.id)
    .eq('status', 'waiting')
    .select('id');
  if (claimError) throw claimError;
  if (!claimed || claimed.length === 0) {
    throw new ApiError(ERROR_CODES.ALREADY_STARTED, 'Game has already started', 409);
  }

  try {
    const state = createGame(members.map((m) => m.player_id), secureRandomInt);
    const game = await createUsurperGame(client, room.id, state);
    if (!game) {
      throw new ApiError(ERROR_CODES.ALREADY_STARTED, 'Game has already started', 409);
    }
    return game;
  } catch (error) {
    // No game was made: the room waits again
    if (!(error instanceof ApiError)) {
      await client.from('rooms').update({ status: 'waiting' }).eq('id', room.id).eq('status', 'started');
    }
    throw error;
  }
}
