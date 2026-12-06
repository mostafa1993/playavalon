/**
 * Usurper: what the server sends one player about a game.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { getConnectionStatus } from '@/lib/domain/connection-status';
import { findRoomById, isPlayerInRoom } from '@/lib/supabase/rooms';
import type { UsurperGame } from '@/lib/supabase/usurper-games';
import type { UsurperGameResponse } from './types';
import { viewFor } from './view';

export async function buildGameResponse(
  client: SupabaseClient,
  game: UsurperGame,
  userId: string
): Promise<UsurperGameResponse> {
  const [room, playersResult] = await Promise.all([
    findRoomById(client, game.room_id),
    client.from('players').select('id, display_name, last_activity_at').in('id', game.seating_order),
  ]);
  if (playersResult.error) throw playersResult.error;

  const displayNames: Record<string, string> = {};
  const connected: Record<string, boolean> = {};
  for (const player of (playersResult.data ?? []) as Array<{
    id: string;
    display_name: string;
    last_activity_at: string | null;
  }>) {
    displayNames[player.id] = player.display_name;
    connected[player.id] = player.last_activity_at
      ? getConnectionStatus(player.last_activity_at).is_connected
      : false;
  }

  let nextRoom: UsurperGameResponse['next_room'] = null;
  if (game.next_room_id) {
    const next = await findRoomById(client, game.next_room_id);
    if (next) {
      nextRoom = {
        code: next.code,
        status: next.status,
        is_member: await isPlayerInRoom(client, next.id, userId),
      };
    }
  }

  return {
    game_id: game.id,
    room_code: room?.code ?? null,
    is_manager: room?.manager_id === userId,
    version: game.version,
    ended_at: game.ended_at,
    view: viewFor(game.state, userId, {
      displayNames,
      connected,
      // Ended without the game reaching its own end: the room closed mid-game
      abandoned: game.ended_at !== null && game.state.phase !== 'game_over',
    }),
    next_room: nextRoom,
  };
}
