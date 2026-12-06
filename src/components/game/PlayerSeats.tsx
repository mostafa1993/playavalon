'use client';

/**
 * PlayerSeats Component
 * Avalon's players around the round table (RoundTable, shared with the other
 * game): who leads, who is picked or proposed, who holds the Lady of the Lake,
 * who has voted, and the votes when they are shown.
 * T042, T043: Updated for Phase 6 to show disconnect status
 */

import { RoundTable, TableMessage, TableVoteResult, type TableSeat } from '@/components/table/RoundTable';
import type { GamePlayer, CenterMessage, GamePhase, VoteRevealData, VoteInfo } from '@/types/game';

/**
 * T003: Find a player's vote from the votes array
 * Returns the vote info if found, undefined otherwise
 */
function findPlayerVote(playerId: string, votes: VoteInfo[] | undefined): VoteInfo | undefined {
  if (!votes) return undefined;
  return votes.find(v => v.player_id === playerId);
}

interface PlayerSeatsProps {
  players: GamePlayer[];
  currentPlayerId: string | null;
  selectedTeam?: string[];
  onPlayerClick?: (playerId: string) => void;
  selectable?: boolean;
  maxSelectable?: number;
  ladyHolderId?: string | null;
  /** Disable selection for these player IDs (e.g., previous Lady holders) */
  disabledPlayerIds?: string[];
  /** Feature 007: Draft team selection (leader's tentative selection) */
  draftTeam?: string[] | null;
  /** Feature 007: Whether draft selection is in progress */
  isDraftInProgress?: boolean;
  /** Feature 008: Game context for center messages */
  gamePhase?: GamePhase;
  questNumber?: number;
  questRequirement?: { size: number };
  isCurrentPlayerLeader?: boolean;
  isOnQuestTeam?: boolean;
  lastQuestResult?: 'success' | 'failed' | null;
  gameWinner?: 'good' | 'evil' | null;
  isAssassin?: boolean;
  /** Feature 013: Vote reveal inline display */
  voteRevealActive?: boolean;
  voteRevealData?: VoteRevealData;
}

export function PlayerSeats({
  players,
  currentPlayerId,
  selectedTeam = [],
  onPlayerClick,
  selectable = false,
  maxSelectable = 0,
  ladyHolderId,
  disabledPlayerIds = [],
  draftTeam,
  isDraftInProgress = false,
  gamePhase,
  questNumber,
  questRequirement,
  isCurrentPlayerLeader = false,
  isOnQuestTeam = false,
  lastQuestResult,
  gameWinner,
  isAssassin = false,
  voteRevealActive = false,
  voteRevealData,
}: PlayerSeatsProps) {
  /**
   * Feature 008: Get dynamic center message based on game state
   * T006: getCenterMessage() skeleton
   * T011: Enhanced with leader context
   * T013-T018: All phase messages
   * T020: Defensive checks for missing/null data
   */
  const getCenterMessage = (): CenterMessage => {
    // T020: Defensive checks - provide safe defaults
    const phase = gamePhase || 'team_building';
    const quest = questNumber || 1;
    const teamSize = questRequirement?.size || 0;

    // T020: Safely get leader name
    const leader = players.find((p) => p.is_leader);
    let leaderName = leader?.display_name || 'Leader';

    // T020: Safely get Lady holder name
    const ladyHolder = players.find((p) => p.id === ladyHolderId);
    let ladyName = ladyHolder?.display_name || 'Player';

    // T012: Truncate long display names to 15 chars + "..."
    if (leaderName.length > 15) {
      leaderName = leaderName.slice(0, 15) + '...';
    }
    if (ladyName.length > 15) {
      ladyName = ladyName.slice(0, 15) + '...';
    }

    // T007, T011: Team building phase (enhanced with leader context)
    if (phase === 'team_building') {
      return {
        line1: `Quest ${quest}`,
        line2: isCurrentPlayerLeader
          ? `Select ${teamSize} players for the quest`
          : `${leaderName} is selecting a team`,
      };
    }

    // T008: Voting phase
    if (phase === 'voting') {
      return {
        line1: `Quest ${quest}`,
        line2: 'Vote on the proposed team',
      };
    }

    // T014: Quest execution phase
    if (phase === 'quest') {
      return {
        line1: `Quest ${quest}`,
        line2: isOnQuestTeam
          ? 'Submit your quest action'
          : 'Quest team is deciding...',
      };
    }

    // T015: Quest result phase
    if (phase === 'quest_result') {
      return {
        line1: `Quest ${quest}`,
        line2: lastQuestResult === 'success'
          ? 'Quest succeeded!'
          : 'Quest failed!',
      };
    }

    // T016: Assassin phase
    if (phase === 'assassin') {
      return {
        line1: 'Assassin Phase',
        line2: isAssassin
          ? 'Select your target'
          : 'The Assassin is choosing...',
      };
    }

    // T017: Lady of the Lake phase
    if (phase === 'lady_of_lake') {
      const isLadyHolder = ladyHolderId === currentPlayerId;
      return {
        line1: 'Lady of the Lake',
        line2: isLadyHolder
          ? 'Select a player to investigate'
          : `${ladyName} is investigating...`,
      };
    }

    // T018: Game over phase
    if (phase === 'game_over') {
      return {
        line1: 'Game Over',
        line2: gameWinner === 'good' ? 'Good Wins!' : 'Evil Wins!',
      };
    }

    // T019: Fallback for unknown phases
    return {
      line1: `Quest ${quest}`,
      line2: 'Game in progress...',
    };
  };

  const isSelected = (playerId: string) => selectedTeam.includes(playerId);
  const canSelect = selectable && selectedTeam.length < maxSelectable;
  const isDisabled = (playerId: string) => disabledPlayerIds.includes(playerId);

  // Feature 007: Draft team selection state
  // For leader (selectable=true): use local selectedTeam (handled by isSelected)
  // For other players: show draft_team from server
  const isDraftSelected = (playerId: string) => {
    if (selectable) return false; // Leader uses selectedTeam for instant feedback
    return isDraftInProgress && draftTeam && draftTeam.includes(playerId);
  };

  // T009: Get dynamic center message
  const centerMessage = getCenterMessage();

  const seats: TableSeat[] = players.map((player) => {
    const isMe = player.id === currentPlayerId;
    const selected = isSelected(player.id);
    const disabled = isDisabled(player.id);
    // Feature 007: the leader's own picks, or the draft the others watch
    const inDraftSelection = isDraftSelected(player.id) ?? false;
    const isProposed = player.is_on_team ?? false; // Officially proposed team
    const vote = voteRevealActive ? findPlayerVote(player.id, voteRevealData?.votes)?.vote : undefined;

    return {
      id: player.id,
      name: player.display_name,
      isMe,
      state: selected || inDraftSelection ? 'picked' : isProposed ? 'proposed' : 'idle',
      leader: player.is_leader,
      pulsing: inDraftSelection && selectable,
      raised: selected,
      faded: disabled,
      clickable: selectable && !disabled && (selected || canSelect || !isMe),
      // T042: Check connection status
      disconnected: !player.is_connected,
      hasVoted: player.has_voted,
      vote: vote === 'approve' ? 'yes' : vote === 'reject' ? 'no' : undefined,
      token: ladyHolderId === player.id ? { icon: '🌊', title: 'Lady of the Lake' } : undefined,
    };
  });

  return (
    <RoundTable
      seats={seats}
      showVotes={voteRevealActive}
      onSeatClick={onPlayerClick}
      center={
        // Feature 013: the vote summary while the votes are shown
        voteRevealActive && voteRevealData ? (
          <TableVoteResult
            passed={voteRevealData.isApproved}
            yes={voteRevealData.approveCount}
            no={voteRevealData.rejectCount}
          />
        ) : (
          <TableMessage line1={centerMessage.line1} line2={centerMessage.line2} />
        )
      }
    />
  );
}
