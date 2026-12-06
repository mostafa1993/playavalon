/**
 * API Route: GET /api/rooms/[code]/game
 * Get the game for a room (convenience endpoint for lobby -> game transition)
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { findRoomByCode, isPlayerInRoom } from '@/lib/supabase/rooms';
import { getGameByRoomId } from '@/lib/supabase/games';
import { getUsurperGameByRoomId } from '@/lib/supabase/usurper-games';
import { validateRoomCode } from '@/lib/domain/validation';
import { errors, handleError } from '@/lib/utils/errors';

interface RouteParams {
  params: Promise<{ code: string }>;
}

/**
 * GET /api/rooms/[code]/game
 * Get game ID for a room
 */
export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { code } = await params;

    const user = await getCurrentUser();
    if (!user) {
      return errors.unauthorized();
    }

    // Validate room code format
    const codeValidation = validateRoomCode(code);
    if (!codeValidation.valid) {
      return NextResponse.json(
        { error: { code: 'INVALID_ROOM_CODE', message: codeValidation.error } },
        { status: 400 }
      );
    }

    const supabase = createServiceClient();

    // Find the room
    const room = await findRoomByCode(supabase, code);
    if (!room) {
      return errors.roomNotFound();
    }

    // Check if player is in this room
    const isMember = await isPlayerInRoom(supabase, room.id, user.id);
    if (!isMember) {
      return errors.notRoomMember();
    }

    if (room.game_type === 'usurper') {
      const game = await getUsurperGameByRoomId(supabase, room.id);
      return NextResponse.json({
        data: {
          game_type: 'usurper',
          has_game: game !== null,
          game_id: game?.id ?? null,
          phase: game?.state.phase ?? null,
        },
      });
    }

    // Get game for room (handle case where games table might not exist yet)
    try {
      const game = await getGameByRoomId(supabase, room.id);

      if (!game) {
        return NextResponse.json({
          data: {
            game_type: 'avalon',
            has_game: false,
            game_id: null,
            phase: null,
          },
        });
      }

      return NextResponse.json({
        data: {
          game_type: 'avalon',
          has_game: true,
          game_id: game.id,
          phase: game.phase,
          current_quest: game.current_quest,
          current_leader_id: game.current_leader_id,
        },
      });
    } catch {
      // If games table doesn't exist or query fails, return no game
      return NextResponse.json({
        data: {
          game_type: 'avalon',
          has_game: false,
          game_id: null,
          phase: null,
        },
      });
    }
  } catch (error) {
    return handleError(error);
  }
}
