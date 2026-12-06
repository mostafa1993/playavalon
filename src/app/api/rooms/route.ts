/**
 * API Routes for Rooms
 * POST /api/rooms - Create a new room
 * GET /api/rooms - List waiting rooms
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { getWaitingRooms } from '@/lib/supabase/rooms';
import { computeRolesInPlay } from '@/lib/domain/role-config';
import { createRoomForPlayer, type RoomSettings } from '@/lib/rooms/create-room-for-player';
import { errors, handleError } from '@/lib/utils/errors';
import { isValidRoleConfig, pickRoleConfig } from '@/types/role-config';
import type { CreateRoomPayload, CreateRoomResponse } from '@/types/room';

/**
 * POST /api/rooms - Create a new room
 */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return errors.unauthorized();
    }

    // Parse body
    const body = await request.json() as CreateRoomPayload;

    const supabase = createServiceClient();

    // Feature 024: defaults to 0 (no bots) if not provided
    const agentCount = Math.max(0, Math.floor(body.agent_count ?? 0));

    let settings: RoomSettings;
    if (body.game_type === 'usurper') {
      settings = { game_type: 'usurper', expected_players: body.expected_players, agent_count: agentCount };
    } else if (body.game_type === 'avalon') {
      // Role configuration is required: it states whether Merlin is in the game
      if (!isValidRoleConfig(body.role_config)) {
        return errors.invalidRequest(
          'role_config must be a role setup with merlin set to true or false'
        );
      }
      settings = {
        game_type: 'avalon',
        expected_players: body.expected_players,
        role_config: pickRoleConfig(body.role_config),
        intro_phase_enabled: body.intro_phase_enabled === true,
        agent_count: agentCount,
        // AI review is turned on afterwards, from the lobby
        ai_review_enabled: false,
        ai_review_mode: 'blind',
      };
    } else {
      return errors.invalidRequest('game_type must be "avalon" or "usurper"');
    }

    // Validates the settings, and refuses a player already in a waiting or dealt room
    const room = await createRoomForPlayer(supabase, user.id, settings);

    const response: CreateRoomResponse = {
      id: room.id,
      code: room.code,
      manager_id: room.manager_id,
      expected_players: room.expected_players,
      status: room.status,
      created_at: room.created_at,
      game_type: room.game_type,
      role_config: room.role_config,
      lady_of_lake_enabled: room.lady_of_lake_enabled,
      roles_in_play: room.game_type === 'avalon' ? computeRolesInPlay(room.role_config) : [],
    };

    return NextResponse.json({ data: response }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}

/**
 * GET /api/rooms - List all waiting rooms
 */
export async function GET() {
  try {
    const supabase = createServiceClient();
    const rooms = await getWaitingRooms(supabase);

    return NextResponse.json({ data: rooms });
  } catch (error) {
    return handleError(error);
  }
}
