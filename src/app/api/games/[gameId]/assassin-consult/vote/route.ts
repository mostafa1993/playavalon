/**
 * POST /api/games/[gameId]/assassin-consult/vote
 * An evil teammate answers the Assassin's poll: who they think Merlin is.
 * Once, while the poll is open (src/lib/domain/assassin-consult.ts).
 */

import { NextResponse } from 'next/server';
import { insertPollVote } from '@/lib/supabase/assassin-consult';
import { consultChanged, consultRequest, refused } from '@/lib/supabase/assassin-consult-request';
import { checkPollVote } from '@/lib/domain/assassin-consult';
import { ApiError, handleError } from '@/lib/utils/errors';
import { ERROR_CODES } from '@/lib/utils/constants';

interface RouteParams {
  params: Promise<{ gameId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { gameId } = await params;
    const body = (await request.json().catch(() => ({}))) as { suspect_id?: unknown };
    const { user, supabase, game, cast, record } = await consultRequest(gameId);

    const refusal = checkPollVote(record, cast, user.id, body.suspect_id, Date.now());
    if (refusal) throw refused(refusal);
    const suspectId = body.suspect_id as string;

    const stored = await insertPollVote(supabase, { game_id: gameId, voter_id: user.id, suspect_id: suspectId });
    if (!stored) throw new ApiError(ERROR_CODES.ALREADY_ANSWERED, 'You have already answered the poll', 409);

    await consultChanged(game);
    return NextResponse.json({ data: { suspect_id: suspectId } });
  } catch (error) {
    return handleError(error);
  }
}
