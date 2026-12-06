/**
 * API Route: POST /api/usurper/[gameId]/action
 * One player's move in a Usurper game. The body is the move (UsurperAction).
 *
 * The rules decide whether it is allowed (applyAction). The game is written
 * only onto the version the move was computed from; when another move got in
 * first, this one is replayed on the game as it now stands.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { getUsurperGameById, saveMove } from '@/lib/supabase/usurper-games';
import { updateRoomStatus, updateRoomActivity } from '@/lib/supabase/rooms';
import { playedInGame } from '@/lib/domain/game-membership';
import { RuleError, applyAction } from '@/lib/usurper/engine';
import { secureRandomInt } from '@/lib/usurper/random';
import { buildGameResponse } from '@/lib/usurper/respond';
import { RULE_ERROR_TEXT } from '@/lib/usurper/text';
import {
  USURPER_CHANGED_EVENT,
  usurperChannelName,
  type UsurperAction,
  type UsurperState,
} from '@/lib/usurper/types';
import { errors, handleError } from '@/lib/utils/errors';

interface RouteParams {
  params: Promise<{ gameId: string }>;
}

/** How many times a move is replayed when other moves keep getting in first */
const MAX_ATTEMPTS = 5;

function ruleRefusal(error: RuleError) {
  return NextResponse.json(
    { error: { code: error.code, message: RULE_ERROR_TEXT[error.code] } },
    { status: 409 }
  );
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { gameId } = await params;

    const user = await getCurrentUser();
    if (!user) {
      return errors.unauthorized();
    }

    const action = (await request.json().catch(() => null)) as UsurperAction | null;
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
      return errors.invalidRequest('Expected a move: { type, ... }');
    }

    const supabase = createServiceClient();

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const game = await getUsurperGameById(supabase, gameId);
      if (!game) {
        return errors.notFound('Game');
      }
      if (!playedInGame(game, user.id)) {
        return errors.notInGame();
      }
      if (game.ended_at) {
        return ruleRefusal(new RuleError('GAME_OVER'));
      }

      let next: UsurperState;
      try {
        next = applyAction(game.state, user.id, action, secureRandomInt);
      } catch (error) {
        if (error instanceof RuleError) return ruleRefusal(error);
        throw error;
      }

      if (!(await saveMove(supabase, game, next))) {
        continue;
      }

      if (next.phase === 'game_over') {
        // The game is written as ended first, so closing its room doesn't
        // mark it abandoned
        await updateRoomStatus(supabase, game.room_id, 'closed');
      } else {
        await updateRoomActivity(supabase, game.room_id);
      }

      // Tell the other screens to fetch the game again. Their polling covers
      // a lost message, so a failure here doesn't fail the move.
      try {
        await supabase
          .channel(usurperChannelName(game.id))
          .httpSend(USURPER_CHANGED_EVENT, { version: game.version + 1 });
      } catch (error) {
        console.error(`[Usurper] broadcast failed for game ${game.id}:`, error);
      }

      const saved = await getUsurperGameById(supabase, gameId);
      if (!saved) {
        return errors.notFound('Game');
      }
      return NextResponse.json({ data: await buildGameResponse(supabase, saved, user.id) });
    }

    return NextResponse.json(
      { error: { code: 'BUSY', message: 'The game is busy. Try again.' } },
      { status: 503 }
    );
  } catch (error) {
    return handleError(error);
  }
}
