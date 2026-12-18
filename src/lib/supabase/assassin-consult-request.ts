/**
 * What the three assassin-consult routes do first: the signed-in player, the
 * game in its assassin phase, and where the consultation stands. Throws the
 * API's error for anything that stops the request there.
 */

import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { getGameById } from '@/lib/supabase/games';
import { loadConsult } from '@/lib/supabase/assassin-consult';
import { playedInGame } from '@/lib/domain/game-membership';
import { broadcastPhaseTransition } from '@/lib/broadcast';
import { ApiError } from '@/lib/utils/errors';
import { ERROR_CODES } from '@/lib/utils/constants';
import type { ConsultRefusal } from '@/lib/domain/assassin-consult';
import type { Game } from '@/types/game';

export async function consultRequest(gameId: string) {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(ERROR_CODES.UNAUTHORIZED, 'Authentication required', 401);

  const supabase = createServiceClient();
  const game = await getGameById(supabase, gameId);
  if (!game) throw new ApiError(ERROR_CODES.NOT_FOUND, 'Game not found', 404);
  if (!playedInGame(game, user.id)) throw new ApiError(ERROR_CODES.NOT_IN_GAME, 'You are not in this game', 403);
  if (game.phase !== 'assassin') {
    throw new ApiError(ERROR_CODES.INVALID_PHASE, 'The game is not in the assassin phase', 400);
  }

  const consult = await loadConsult(supabase, game);
  if (!consult) throw new ApiError(ERROR_CODES.INVALID_PHASE, 'This game has no Assassin', 400);
  return { user, supabase, game, cast: consult.cast, record: consult.record };
}

/** A move the rules refuse, as the API's error. */
export function refused(refusal: ConsultRefusal): ApiError {
  return new ApiError(refusal.code, refusal.message, refusal.status);
}

/**
 * Tell every browser in the game to read the game again now, without waiting
 * for its next poll: the consultation's clocks are short.
 */
export async function consultChanged(game: Game): Promise<void> {
  await broadcastPhaseTransition(game.id, 'assassin', 'assassin', 'assassin_phase', game.current_quest);
}
