/**
 * API Route: POST /api/games/[gameId]/continue
 * Advance from quest_result to lady_of_lake or team_building for next quest
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { getGameById } from '@/lib/supabase/games';
import { getInvestigatedPlayerIds, getPreviousLadyHolderIds } from '@/lib/supabase/lady-investigations';
import { isShowingResults, isTerminalPhase } from '@/lib/domain/game-state-machine';
import { shouldTriggerLadyPhase } from '@/lib/domain/lady-of-lake';
import { checkWinConditions } from '@/lib/domain/win-conditions';
import { updateRoomStatus } from '@/lib/supabase/rooms';
import { errors, handleError } from '@/lib/utils/errors';
import { broadcastPhaseTransition, broadcastGameOver } from '@/lib/broadcast';
import type { ContinueGameResponse, Game, WinReason } from '@/types/game';
import { playedInGame } from '@/lib/domain/game-membership';

interface RouteParams {
  params: Promise<{ gameId: string }>;
}

/** Another request already advanced the game: answer with where it is now. */
async function currentStateResponse(
  supabase: ReturnType<typeof createServiceClient>,
  gameId: string,
  game: Game
) {
  const currentGame = await getGameById(supabase, gameId);
  const response: ContinueGameResponse = {
    phase: currentGame?.phase || game.phase,
    current_quest: currentGame?.current_quest || game.current_quest,
    current_leader_id: currentGame?.current_leader_id || game.current_leader_id,
    winner: currentGame?.winner || undefined,
    win_reason: currentGame?.win_reason || undefined,
  };
  return NextResponse.json({ data: response });
}

/**
 * POST /api/games/[gameId]/continue
 * Move to next quest after viewing results
 */
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { gameId } = await params;

    const user = await getCurrentUser();
    if (!user) {
      return errors.unauthorized();
    }

    const supabase = createServiceClient();

    // Get game
    const game = await getGameById(supabase, gameId);
    if (!game) {
      return NextResponse.json(
        { error: { code: 'GAME_NOT_FOUND', message: 'Game not found' } },
        { status: 404 }
      );
    }

    // Verify player is in this game
    if (!playedInGame(game, user.id)) {
      return errors.notInGame();
    }

    // Check if game is already over
    if (isTerminalPhase(game.phase)) {
      const response: ContinueGameResponse = {
        phase: game.phase,
        current_quest: game.current_quest,
        current_leader_id: game.current_leader_id,
        winner: game.winner || undefined,
        win_reason: game.win_reason || undefined,
      };
      return NextResponse.json({ data: response });
    }

    // Check if in quest_result phase
    if (!isShowingResults(game.phase)) {
      return NextResponse.json(
        { error: { code: 'INVALID_PHASE', message: 'Can only continue from quest_result phase' } },
        { status: 400 }
      );
    }

    // The deciding quest's result has been shown: end the game, or give the
    // assassin the chance to find Merlin.
    const { data: merlinCheck } = await supabase
      .from('player_roles')
      .select('id')
      .eq('room_id', game.room_id)
      .eq('special_role', 'merlin')
      .maybeSingle();

    const winCheck = checkWinConditions(game.quest_results, 0, !!merlinCheck);

    if (winCheck.assassinPhase) {
      const { data: updateResult, error: updateError } = await supabase
        .from('games')
        .update({ phase: 'assassin' })
        .eq('id', gameId)
        .eq('phase', 'quest_result')
        .select()
        .single();

      if (updateError || !updateResult) {
        return currentStateResponse(supabase, gameId, game);
      }

      await broadcastPhaseTransition(
        gameId,
        'assassin',
        'quest_result',
        'assassin_phase',
        game.current_quest
      );

      const response: ContinueGameResponse = {
        phase: 'assassin',
        current_quest: game.current_quest,
        current_leader_id: game.current_leader_id,
      };
      return NextResponse.json({ data: response });
    }

    if (winCheck.gameOver && winCheck.winner) {
      const { data: updateResult, error: updateError } = await supabase
        .from('games')
        .update({
          phase: 'game_over',
          winner: winCheck.winner,
          win_reason: winCheck.reason,
          ended_at: new Date().toISOString(),
        })
        .eq('id', gameId)
        .eq('phase', 'quest_result')
        .select()
        .single();

      if (updateError || !updateResult) {
        return currentStateResponse(supabase, gameId, game);
      }

      await updateRoomStatus(supabase, game.room_id, 'closed');
      await broadcastGameOver(gameId, winCheck.winner, winCheck.reason as WinReason);

      const response: ContinueGameResponse = {
        phase: 'game_over',
        current_quest: game.current_quest,
        current_leader_id: game.current_leader_id,
        winner: winCheck.winner,
        win_reason: winCheck.reason || undefined,
      };
      return NextResponse.json({ data: response });
    }

    // Check if Lady phase should trigger (after Quest 2, 3, 4)
    let shouldGoToLadyPhase = false;
    if (game.lady_enabled === true) {
      try {
        const [investigatedIds, previousHolderIds] = await Promise.all([
          getInvestigatedPlayerIds(supabase, gameId),
          getPreviousLadyHolderIds(supabase, gameId),
        ]);
        shouldGoToLadyPhase = shouldTriggerLadyPhase(
          game.current_quest,
          game.lady_enabled,
          investigatedIds,
          previousHolderIds,
          game.seating_order,
          game.lady_holder_id
        );
      } catch {
        shouldGoToLadyPhase = false;
      }
    }

    if (shouldGoToLadyPhase) {
      const { data: updateResult, error: updateError } = await supabase
        .from('games')
        .update({ phase: 'lady_of_lake' })
        .eq('id', gameId)
        .eq('phase', 'quest_result')
        .select()
        .single();

      if (updateError || !updateResult) {
        const currentGame = await getGameById(supabase, gameId);
        const response: ContinueGameResponse = {
          phase: currentGame?.phase || 'team_building',
          current_quest: currentGame?.current_quest || game.current_quest,
          current_leader_id: currentGame?.current_leader_id || game.current_leader_id,
        };
        return NextResponse.json({ data: response });
      }

      await broadcastPhaseTransition(
        gameId,
        'lady_of_lake',
        'quest_result',
        'quest_result_shown',
        game.current_quest
      );

      const response: ContinueGameResponse = {
        phase: 'lady_of_lake',
        current_quest: game.current_quest,
        current_leader_id: game.current_leader_id,
      };

      return NextResponse.json({ data: response });
    }

    const nextLeaderIndex = (game.leader_index + 1) % game.seating_order.length;
    const nextLeaderId = game.seating_order[nextLeaderIndex];
    const nextQuest = game.current_quest + 1;

    const { data: updateResult, error: updateError } = await supabase
      .from('games')
      .update({
        phase: 'team_building',
        current_quest: nextQuest,
        leader_index: nextLeaderIndex,
        current_leader_id: nextLeaderId,
      })
      .eq('id', gameId)
      .eq('phase', 'quest_result')
      .select()
      .single();

    if (updateError || !updateResult) {
      const currentGame = await getGameById(supabase, gameId);
      const response: ContinueGameResponse = {
        phase: currentGame?.phase || 'team_building',
        current_quest: currentGame?.current_quest || game.current_quest + 1,
        current_leader_id: currentGame?.current_leader_id || nextLeaderId,
      };
      return NextResponse.json({ data: response });
    }

    await broadcastPhaseTransition(
      gameId,
      'team_building',
      'quest_result',
      'quest_result_shown',
      nextQuest
    );

    const response: ContinueGameResponse = {
      phase: 'team_building',
      current_quest: nextQuest,
      current_leader_id: nextLeaderId,
    };

    return NextResponse.json({ data: response });
  } catch (error) {
    return handleError(error);
  }
}
