/**
 * POST /api/games/[gameId]/assassin-consult/partner
 * The Assassin, having chosen a talk, picks the evil teammate to talk with:
 * once, while the talk's time runs (src/lib/domain/assassin-consult.ts).
 */

import { NextResponse } from 'next/server';
import { pickConsultPartner } from '@/lib/supabase/assassin-consult';
import { consultChanged, consultRequest, refused } from '@/lib/supabase/assassin-consult-request';
import { checkPickPartner } from '@/lib/domain/assassin-consult';
import { ApiError, handleError } from '@/lib/utils/errors';
import { ERROR_CODES } from '@/lib/utils/constants';

interface RouteParams {
  params: Promise<{ gameId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { gameId } = await params;
    const body = (await request.json().catch(() => ({}))) as { player_id?: unknown };
    const { user, supabase, game, cast, record } = await consultRequest(gameId);

    const now = new Date();
    const refusal = checkPickPartner(record, cast, user.id, body.player_id, now.getTime());
    if (refusal) throw refused(refusal);
    const partnerId = body.player_id as string;

    const picked = await pickConsultPartner(supabase, gameId, partnerId, now.toISOString());
    if (!picked) throw new ApiError(ERROR_CODES.CONSULT_ALREADY_CHOSEN, 'A teammate is already picked', 409);

    await consultChanged(game);
    return NextResponse.json({ data: { partner_id: partnerId } });
  } catch (error) {
    return handleError(error);
  }
}
