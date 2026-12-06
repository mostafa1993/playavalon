/**
 * API Route: GET /api/usurper/[gameId]
 * A Usurper game as one of its players may see it.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { getUsurperGameById } from '@/lib/supabase/usurper-games';
import { playedInGame } from '@/lib/domain/game-membership';
import { buildGameResponse } from '@/lib/usurper/respond';
import { errors, handleError } from '@/lib/utils/errors';

interface RouteParams {
  params: Promise<{ gameId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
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

    return NextResponse.json({ data: await buildGameResponse(supabase, game, user.id) });
  } catch (error) {
    return handleError(error);
  }
}
