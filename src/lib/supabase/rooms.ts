/**
 * Room database queries
 * Updated for Phase 6: Player Recovery & Reconnection
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { GameType, Room, RoomInsert, RoomPlayer, RoomStatus } from '@/types/database';
import type { RoomListItem, RoomDetails, RoomPlayerInfo } from '@/types/room';
import { getConnectionStatus } from '@/lib/domain/connection-status';
import { longestPresentHuman, type RoomMember } from '@/lib/domain/room-members';

/**
 * Find a room by code
 */
export async function findRoomByCode(
  client: SupabaseClient,
  code: string
): Promise<Room | null> {
  const { data, error } = await client
    .from('rooms')
    .select('*')
    .eq('code', code.toUpperCase())
    .single();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data as Room | null;
}

/**
 * Find a room by ID
 */
export async function findRoomById(
  client: SupabaseClient,
  id: string
): Promise<Room | null> {
  const { data, error } = await client
    .from('rooms')
    .select('*')
    .eq('id', id)
    .single();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return data as Room | null;
}

/**
 * Create a new room
 */
export async function createRoom(
  client: SupabaseClient,
  room: RoomInsert
): Promise<Room> {
  const { data, error } = await client
    .from('rooms')
    .insert(room)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Room;
}

/**
 * Update room status
 */
export async function updateRoomStatus(
  client: SupabaseClient,
  roomId: string,
  status: Room['status']
): Promise<Room> {
  const { data, error } = await client
    .from('rooms')
    .update({
      status,
      last_activity_at: new Date().toISOString()
    })
    .eq('id', roomId)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Room;
}

/**
 * Update room activity timestamp
 */
export async function updateRoomActivity(
  client: SupabaseClient,
  roomId: string
): Promise<void> {
  const { error } = await client
    .from('rooms')
    .update({ last_activity_at: new Date().toISOString() })
    .eq('id', roomId);

  if (error) {
    throw error;
  }
}

/**
 * T040: Update Lady of Lake holder for a room
 */
export async function updateLadyOfLakeHolder(
  client: SupabaseClient,
  roomId: string,
  holderId: string | null
): Promise<void> {
  const { error } = await client
    .from('rooms')
    .update({
      lady_of_lake_holder_id: holderId,
      last_activity_at: new Date().toISOString()
    })
    .eq('id', roomId);

  if (error) {
    throw error;
  }
}

/**
 * Get all active rooms (waiting and in_progress) with player counts
 * Filters out stale rooms (inactive for more than 24 hours)
 * Feature 015: Also returns status and current_game_id for watch functionality
 */
export async function getWaitingRooms(
  client: SupabaseClient
): Promise<RoomListItem[]> {
  // Calculate cutoff time (24 hours ago)
  const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await client
    .from('rooms')
    .select(`
      id,
      code,
      game_type,
      manager_id,
      expected_players,
      created_at,
      last_activity_at,
      status,
      players:room_players(count)
    `)
    .in('status', ['waiting', 'started'])  // Feature 015: Include started games for watching
    .gte('last_activity_at', cutoffTime)  // Only show rooms active within 24h
    .order('last_activity_at', { ascending: false });  // Most recently active first

  if (error) {
    throw error;
  }

  // Get manager display names
  const managerIds = (data || []).map((r: { manager_id: string }) => r.manager_id);
  const { data: managers } = await client
    .from('players')
    .select('id, display_name')
    .in('id', managerIds);

  const managerMap = new Map(
    (managers || []).map((m: { id: string; display_name: string }) => [m.id, m.display_name])
  );

  // Feature 015: Get active games for started rooms
  const startedRoomIds = (data || [])
    .filter((r: { status: string }) => r.status === 'started')
    .map((r: { id: string }) => r.id);

  let gameMap = new Map<string, string>();
  if (startedRoomIds.length > 0) {
    const { data: games } = await client
      .from('games')
      .select('id, room_id')
      .in('room_id', startedRoomIds)
      .is('ended_at', null);  // Only active games

    gameMap = new Map(
      (games || []).map((g: { id: string; room_id: string }) => [g.room_id, g.id])
    );
  }

  return (data || []).map((room: {
    id: string;
    code: string;
    game_type: GameType;
    manager_id: string;
    expected_players: number;
    created_at: string;
    last_activity_at: string;
    status: string;
    players: { count: number }[];
  }) => {
    const currentPlayers = room.players[0]?.count || 0;
    return {
      id: room.id,
      code: room.code,
      game_type: room.game_type,
      manager_display_name: managerMap.get(room.manager_id) || 'Unknown',
      expected_players: room.expected_players,
      current_players: currentPlayers,
      is_full: currentPlayers >= room.expected_players,
      created_at: room.created_at,
      last_activity_at: room.last_activity_at,
      // Feature 015: Include status and game ID for watch functionality
      status: room.status as RoomStatus,
      current_game_id: gameMap.get(room.id) || null,
    };
  });
}

/**
 * Get room details with players
 * T037, T038: Updated for Phase 6 to include player connection status
 */
export async function getRoomDetails(
  client: SupabaseClient,
  roomId: string,
  currentUserId: string
): Promise<RoomDetails | null> {
  // Get room
  const room = await findRoomById(client, roomId);
  if (!room) return null;

  // Get players in room with their info (including last_activity_at for Phase 6)
  const { data: roomPlayers, error: rpError } = await client
    .from('room_players')
    .select(`
      player_id,
      joined_at,
      is_connected,
      is_bot,
      players!inner (
        id,
        display_name,
        last_activity_at
      )
    `)
    .eq('room_id', roomId);

  if (rpError) {
    throw rpError;
  }

  // Get role confirmations if roles distributed — including per-player details
  // so the lobby UI can show exactly who has/hasn't confirmed and who has
  // disappeared (stale player_roles row for a player no longer in room_players).
  let confirmations:
    | {
        total: number;
        confirmed: number;
        details: Array<{
          player_id: string;
          display_name: string;
          is_confirmed: boolean;
          in_room: boolean;
        }>;
      }
    | undefined;
  if (room.status === 'roles_distributed') {
    const { data: roles, error: rolesError } = await client
      .from('player_roles')
      .select(`
        player_id,
        is_confirmed,
        players!inner ( display_name )
      `)
      .eq('room_id', roomId);

    if (rolesError) {
      throw rolesError;
    }

    const currentMemberIds = new Set((roomPlayers || []).map((rp: { player_id: string }) => rp.player_id));

    const details = (roles || []).map((r: {
      player_id: string;
      is_confirmed: boolean;
      players: { display_name: string } | { display_name: string }[];
    }) => {
      const playerData = Array.isArray(r.players) ? r.players[0] : r.players;
      return {
        player_id: r.player_id,
        display_name: playerData?.display_name || 'Unknown',
        is_confirmed: r.is_confirmed,
        in_room: currentMemberIds.has(r.player_id),
      };
    });

    confirmations = {
      total: details.length,
      confirmed: details.filter((d) => d.is_confirmed).length,
      details,
    };
  }

  // Map players with computed connection status (Phase 6)
  // Note: Supabase !inner join returns single object, not array
  const players: RoomPlayerInfo[] = (roomPlayers || []).map((rp: {
    player_id: string;
    joined_at: string;
    is_connected: boolean;
    is_bot?: boolean;
    players: { id: string; display_name: string; last_activity_at?: string } | { id: string; display_name: string; last_activity_at?: string }[];
  }) => {
    // Handle both single object (correct) and array (defensive) cases
    const playerData = Array.isArray(rp.players) ? rp.players[0] : rp.players;

    // T038: Compute connection status from last_activity_at
    const lastActivityAt = playerData?.last_activity_at;
    let connectionStatus = { is_connected: rp.is_connected, seconds_since_activity: 0 };

    if (lastActivityAt) {
      connectionStatus = getConnectionStatus(lastActivityAt);
    }

    return {
      id: rp.player_id,
      display_name: playerData?.display_name || 'Unknown',
      is_manager: rp.player_id === room.manager_id,
      is_connected: connectionStatus.is_connected,
      joined_at: rp.joined_at,
      last_activity_at: lastActivityAt,
      seconds_since_activity: connectionStatus.seconds_since_activity,
      // Feature 024
      is_bot: rp.is_bot === true,
    };
  });

  // Find current player
  const currentPlayer = players.find(p => p.id === currentUserId);

  return {
    room,
    players,
    current_player: currentPlayer ? {
      id: currentPlayer.id,
      display_name: currentPlayer.display_name,
      is_manager: currentPlayer.is_manager,
    } : {
      id: currentUserId,
      display_name: 'Unknown',
      is_manager: false,
    },
    confirmations,
  };
}

/**
 * Add player to room
 */
export async function addPlayerToRoom(
  client: SupabaseClient,
  roomId: string,
  playerId: string,
  isBot: boolean = false,
): Promise<RoomPlayer> {
  const { data, error } = await client
    .from('room_players')
    .insert({
      room_id: roomId,
      player_id: playerId,
      is_bot: isBot,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }

  // Update room activity
  await updateRoomActivity(client, roomId);

  return data as RoomPlayer;
}

/**
 * Remove player from room
 */
export async function removePlayerFromRoom(
  client: SupabaseClient,
  roomId: string,
  playerId: string
): Promise<void> {
  const { error } = await client
    .from('room_players')
    .delete()
    .eq('room_id', roomId)
    .eq('player_id', playerId);

  if (error) {
    throw error;
  }

  await updateRoomActivity(client, roomId);
}

/**
 * Get player count in room
 */
export async function getRoomPlayerCount(
  client: SupabaseClient,
  roomId: string
): Promise<number> {
  const { count, error } = await client
    .from('room_players')
    .select('*', { count: 'exact', head: true })
    .eq('room_id', roomId);

  if (error) {
    throw error;
  }

  return count ?? 0;
}

/**
 * Check if player is in room
 */
export async function isPlayerInRoom(
  client: SupabaseClient,
  roomId: string,
  playerId: string
): Promise<boolean> {
  const { count, error } = await client
    .from('room_players')
    .select('*', { count: 'exact', head: true })
    .eq('room_id', roomId)
    .eq('player_id', playerId);

  if (error) {
    throw error;
  }

  return (count ?? 0) > 0;
}

/**
 * Get a room's members: who, since when, and whether a bot
 */
export async function getRoomMembers(
  client: SupabaseClient,
  roomId: string
): Promise<RoomMember[]> {
  const { data, error } = await client
    .from('room_players')
    .select('player_id, joined_at, is_bot')
    .eq('room_id', roomId);

  if (error) {
    throw error;
  }

  return (data ?? []) as RoomMember[];
}

/**
 * Pass the manager role to the longest-present human member, when the
 * manager leaves. Returns the new manager, or null when no human is left.
 */
export async function transferManager(
  client: SupabaseClient,
  roomId: string
): Promise<string | null> {
  const newManagerId = longestPresentHuman(await getRoomMembers(client, roomId));
  if (!newManagerId) {
    return null;
  }

  const { error } = await client
    .from('rooms')
    .update({ manager_id: newManagerId })
    .eq('id', roomId);

  if (error) {
    throw error;
  }

  return newManagerId;
}
