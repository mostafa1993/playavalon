/**
 * API Route: POST /api/rooms/[code]/start
 * Start the game (manager only). Avalon: after all confirmations. Usurper: once
 * the room is full; this deals the game.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { findRoomByCode, updateRoomStatus } from '@/lib/supabase/rooms';
import { allPlayersConfirmed } from '@/lib/supabase/roles';
import { validateRoomCode } from '@/lib/domain/validation';
import { startUsurperGame } from '@/lib/usurper/start';
import { errors, handleError } from '@/lib/utils/errors';

interface RouteParams {
  params: Promise<{ code: string }>;
}

/**
 * POST /api/rooms/[code]/start
 * Start the game (manager only)
 */
export async function POST(request: Request, { params }: RouteParams) {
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

    // Check if player is manager
    if (room.manager_id !== user.id) {
      return errors.notRoomManager();
    }

    // Usurper has no role distribution: the manager starts the full room, and
    // the game is dealt here
    if (room.game_type === 'usurper') {
      const game = await startUsurperGame(supabase, room);
      return NextResponse.json({
        data: { started: true, room_code: code, status: 'started', game_id: game.id },
      });
    }

    // Check current status
    if (room.status === 'started') {
      return errors.alreadyStarted();
    }

    if (room.status === 'waiting') {
      return errors.rolesNotDistributed();
    }

    // Check if all players confirmed
    const confirmed = await allPlayersConfirmed(supabase, room.id);
    if (!confirmed) {
      return errors.notAllConfirmed();
    }

    // Start the game
    await updateRoomStatus(supabase, room.id, 'started');

    return NextResponse.json({
      data: {
        started: true,
        room_code: code,
        status: 'started',
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
