/**
 * API Route: POST /api/usurper/[gameId]/play-again
 * Open the next room for a finished Usurper game's players, with the same
 * number of seats and bots.
 *
 * Any player of the game may ask. The first room linked to the game is the
 * next room: a caller who made a room and then finds another already linked
 * closes their own and is sent to the linked one.
 *
 * Responds with { status, room_code }, as Avalon's play-again does:
 *   - 'created' (201): the caller made the room and is its manager and first member
 *   - 'linked' (200): the next room already exists
 *   - 'being_created' (202, room_code null): the link changed while reading it; ask again
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { getUsurperGameById, linkNextRoom } from '@/lib/supabase/usurper-games';
import { findRoomById, updateRoomStatus } from '@/lib/supabase/rooms';
import { getPlayerCurrentRoom } from '@/lib/supabase/players';
import { createRoomForPlayer } from '@/lib/rooms/create-room-for-player';
import { playedInGame } from '@/lib/domain/game-membership';
import { errors, handleError } from '@/lib/utils/errors';
import type { PlayAgainResult } from '@/types/game';

interface RouteParams {
  params: Promise<{ gameId: string }>;
}

function respond(status: PlayAgainResult['status'], roomCode: string | null, httpStatus: number) {
  const data: PlayAgainResult = { status, room_code: roomCode };
  return NextResponse.json({ data }, { status: httpStatus });
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { gameId } = await params;

    const user = await getCurrentUser();
    if (!user) {
      return errors.unauthorized();
    }

    const supabase = createServiceClient();

    const game = await getUsurperGameById(supabase, gameId);
    if (!game) {
      return errors.notFound('Game');
    }

    if (!playedInGame(game, user.id)) {
      return errors.notInGame();
    }

    if (!game.ended_at) {
      return errors.gameNotOver();
    }

    if (game.next_room_id) {
      const nextRoom = await findRoomById(supabase, game.next_room_id);
      // Gone between the two reads: the link is cleared, ask again
      if (!nextRoom) return respond('being_created', null, 202);
      return respond('linked', nextRoom.code, 200);
    }

    const currentRoom = await getPlayerCurrentRoom(supabase, user.id);
    if (currentRoom) {
      return errors.playerAlreadyInRoom("You're already in another room");
    }

    const finishedRoom = await findRoomById(supabase, game.room_id);
    if (!finishedRoom) {
      return errors.roomNotFound();
    }

    const created = await createRoomForPlayer(supabase, user.id, {
      game_type: 'usurper',
      expected_players: finishedRoom.expected_players,
      agent_count: finishedRoom.agent_count,
    });

    if (!(await linkNextRoom(supabase, game.id, created.id))) {
      // Another player's room was linked first: theirs is the next room
      await updateRoomStatus(supabase, created.id, 'closed');
      const linked = await getUsurperGameById(supabase, gameId);
      const nextRoom = linked?.next_room_id ? await findRoomById(supabase, linked.next_room_id) : null;
      if (!nextRoom) return respond('being_created', null, 202);
      return respond('linked', nextRoom.code, 200);
    }

    return respond('created', created.code, 201);
  } catch (error) {
    return handleError(error);
  }
}
