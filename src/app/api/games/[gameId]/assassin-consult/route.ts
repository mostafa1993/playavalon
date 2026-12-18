/**
 * POST /api/games/[gameId]/assassin-consult
 * The Assassin chooses how to consult the evil team before striking: a poll,
 * or a talk with one teammate. Once (src/lib/domain/assassin-consult.ts).
 */

import { NextResponse } from 'next/server';
import { chooseConsultMode } from '@/lib/supabase/assassin-consult';
import { consultChanged, consultRequest, refused } from '@/lib/supabase/assassin-consult-request';
import { checkChooseConsult } from '@/lib/domain/assassin-consult';
import { ApiError, handleError } from '@/lib/utils/errors';
import { ERROR_CODES } from '@/lib/utils/constants';
import type { AssassinConsultMode } from '@/types/game';

interface RouteParams {
  params: Promise<{ gameId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { gameId } = await params;
    const body = (await request.json().catch(() => ({}))) as { mode?: unknown };
    const { user, supabase, game, cast, record } = await consultRequest(gameId);

    const refusal = checkChooseConsult(record, cast, user.id, body.mode);
    if (refusal) throw refused(refusal);
    const mode = body.mode as AssassinConsultMode;

    // The countdown runs from here, by the server's clock.
    const chosen = await chooseConsultMode(supabase, gameId, mode, new Date().toISOString());
    if (!chosen) {
      throw new ApiError(ERROR_CODES.CONSULT_ALREADY_CHOSEN, 'The Assassin has already consulted the evil team', 409);
    }

    await consultChanged(game);
    return NextResponse.json({ data: { mode } });
  } catch (error) {
    return handleError(error);
  }
}
