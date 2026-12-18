'use client';

/**
 * Game Page
 * Main game play screen with video calling split layout
 */

import { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { GameBoard } from '@/components/game/GameBoard';
import { VideoRoom } from '@/components/video';
import { ViewModeToggle } from '@/components/video/ViewModeToggle';
import { VideoControls } from '@/components/video/VideoControls';
import { ChatPanel } from '@/components/video/ChatPanel';
import { LayoutSwapButton } from '@/components/video/LayoutSwapButton';
import { EmojiReactions } from '@/components/video/EmojiReactions';
import { TimerButton } from '@/components/video/TimerButton';
import { useLiveKit } from '@/hooks/useLiveKit';
import { useHeartbeat } from '@/hooks/useHeartbeat';
import { useGameState } from '@/hooks/useGameState';
import { useSpeakingTimer } from '@/hooks/useSpeakingTimer';
import { useAssassinConsult } from '@/hooks/useAssassinConsult';
import { useAuth } from '@/hooks/useAuth';

export default function GamePage() {
  const router = useRouter();
  const params = useParams();
  const gameId = params.gameId as string;
  const { user, loading: authLoading } = useAuth();
  const [initialLeaderIndex, setInitialLeaderIndex] = useState<number | null>(null);
  const { isConnected, viewMode, room, isLayoutSwapped } = useLiveKit();
  const { roomCode, gameState, isManager } = useGameState(gameId);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push(`/login?returnTo=/game/${gameId}`);
    }
  }, [authLoading, user, router, gameId]);

  // Capture the initial leader index on first game state load
  useEffect(() => {
    if (initialLeaderIndex === null && gameState?.game?.leader_index != null) {
      setInitialLeaderIndex(gameState.game.leader_index);
    }
  }, [gameState?.game?.leader_index, initialLeaderIndex]);

  // Stable keys for seat number memoization — avoid recalculating every 3s poll
  const seatingOrderKey = gameState?.game?.seating_order?.join(',') ?? '';
  const participantCount = room ? room.remoteParticipants.size + 1 : 0;

  // Build seat numbers: first leader = seat 1, then clockwise
  const seatNumbers = useMemo(() => {
    if (!gameState?.game?.seating_order || !gameState.players || !room || initialLeaderIndex === null) return undefined;

    const { seating_order } = gameState.game;
    const leader_index = initialLeaderIndex;
    const playerCount = seating_order.length;
    const map = new Map<string, number>();

    const participants = [
      room.localParticipant,
      ...Array.from(room.remoteParticipants.values()),
    ];

    for (let i = 0; i < playerCount; i++) {
      const seatNum = ((i - leader_index + playerCount) % playerCount) + 1;
      const dbPlayerId = seating_order[i];
      const gamePlayer = gameState.players.find((p) => p.id === dbPlayerId);
      if (!gamePlayer) continue;

      const lkParticipant = participants.find(p => p.name === gamePlayer.display_name);
      if (lkParticipant) {
        map.set(lkParticipant.identity, seatNum);
      }
    }

    return map.size > 0 ? map : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatingOrderKey, initialLeaderIndex, participantCount]);

  // Activity heartbeat for disconnect detection
  useHeartbeat({ enabled: !!user });

  // Find the leader's LiveKit identity for speaking timer
  const leaderIdentity = useMemo(() => {
    if (!gameState?.players || !room) return undefined;
    const leader = gameState.players.find((p) => p.is_leader);
    if (!leader) return undefined;
    const participants = [room.localParticipant, ...Array.from(room.remoteParticipants.values())];
    const lkParticipant = participants.find(p => p.name === leader.display_name);
    return lkParticipant?.identity ?? `db-${leader.id}`;
  }, [gameState?.players, room]);

  const speakingTimer = useSpeakingTimer({
    isManager,
    seatNumbers,
    leaderIdentity,
    questNumber: gameState?.game?.current_quest ?? 0,
    inIntroPhase: gameState?.game?.in_intro_phase ?? false,
    voteTrack: gameState?.game?.vote_track ?? 0,
  });

  // Feature 023: auto-end the intro round once the last speaker is done.
  // The intro speaking order ends on the last non-leader; when the manager's
  // client advances past it (timer expiry or skip), currentIndex reaches the
  // order length and we fire the same end-intro call the manual button makes —
  // so the leader's propose form opens without an extra click. The manual
  // button stays as an early-out (end intro before everyone has spoken).
  const introAutoEndedRef = useRef(false);
  const inIntroPhase = gameState?.game?.in_intro_phase ?? false;
  const introOrderDone =
    speakingTimer.speakingOrder.length > 0 &&
    speakingTimer.currentIndex >= speakingTimer.speakingOrder.length;
  useEffect(() => {
    if (!inIntroPhase) {
      introAutoEndedRef.current = false;
      return;
    }
    if (!isManager || !introOrderDone || introAutoEndedRef.current) return;
    introAutoEndedRef.current = true;
    fetch(`/api/games/${gameId}/end-intro`, { method: 'POST' }).catch(() => {
      // Best-effort; on failure allow a retry and fall back to the manual button.
      introAutoEndedRef.current = false;
    });
  }, [inIntroPhase, isManager, introOrderDone, gameId]);

  // The assassin phase: the Assassin, and the teammate picked for a talk, as
  // identities in the voice room (a participant's name is the display name).
  const isAssassinPhase = gameState?.game?.phase === 'assassin';
  const assassinPhase = isAssassinPhase ? gameState?.assassin_phase ?? null : null;
  const assassinId = assassinPhase?.assassin_id ?? null;
  const assassinName = assassinPhase?.assassin_display_name ?? null;
  const partnerId = assassinPhase?.consult?.talk?.partner_id ?? null;
  const partnerName = assassinPhase?.consult?.talk?.partner_display_name ?? null;
  const [assassinIdentity, partnerIdentity] = useMemo(() => {
    if (!room) return [null, null];
    const participants = [room.localParticipant, ...Array.from(room.remoteParticipants.values())];
    const identityOf = (id: string | null, name: string | null) =>
      id === null ? null : participants.find((p) => p.name === name)?.identity ?? `db-${id}`;
    return [identityOf(assassinId, assassinName), identityOf(partnerId, partnerName)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assassinId, assassinName, partnerId, partnerName, room, participantCount]);

  // The Assassin's consultation with the evil team (a poll, or a talk with one
  // teammate): its countdown, and every microphone but the speakers' closed.
  const consultTimer = useAssassinConsult({
    assassinPhase,
    isManager,
    assassinIdentity,
    partnerIdentity,
  });

  // Unified "active timer" — one of the two, depending on phase. Both hooks
  // expose the same shape so downstream (VideoRoom, VideoTile ring) doesn't
  // need to care which kind of turn we're in.
  const activeTimer = isAssassinPhase ? consultTimer : speakingTimer;

  // Manager shortcut: "T" toggles the speaking timer (the assassin phase has nothing to start).
  // timeRemaining is stored in a ref so the effect doesn't re-subscribe every tick.
  const timeRemainingRef = useRef<number | null>(activeTimer.timeRemaining);
  timeRemainingRef.current = activeTimer.timeRemaining;
  const { startTimer, skipToNext } = activeTimer;

  useEffect(() => {
    if (!isManager) return;
    const handleKeydown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 't') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) return;

      e.preventDefault();
      const remaining = timeRemainingRef.current;
      const isRunning = remaining !== null && remaining > 0;
      if (isRunning) {
        skipToNext();
      } else {
        startTimer();
      }
    };
    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  }, [isManager, startTimer, skipToNext]);

  return (
    <main className="h-screen bg-avalon-midnight flex flex-col overflow-hidden">
      {isConnected && (
        <div className={`fixed top-6 ${isLayoutSwapped && viewMode === 'split' ? 'left-4 origin-top-left' : 'right-4 origin-top-right'} md:scale-[1.15] flex items-center gap-2 md:gap-4 px-2 md:px-4 py-1.5 bg-avalon-midnight/60 backdrop-blur-md rounded-full border border-avalon-dark-border/50 z-50`}>
          <ViewModeToggle />
          <div className="flex items-center gap-2">
            <TimerButton
              onStart={activeTimer.startTimer}
              onReset={activeTimer.skipToNext}
              isRunning={activeTimer.timeRemaining !== null && activeTimer.timeRemaining > 0}
              isManager={isManager && !isAssassinPhase}
            />
            <LayoutSwapButton />
            <EmojiReactions />
            <ChatPanel />
            <VideoControls />
          </div>
        </div>
      )}

      <div className={`flex-1 min-h-0 flex ${isLayoutSwapped && viewMode === 'split' ? 'flex-row-reverse' : ''}`}>
        <div
          className={`
            overflow-y-auto transition-none
            ${isConnected && viewMode === 'video' ? 'hidden' : ''}
            ${isConnected && viewMode === 'split' ? 'w-[35%] min-w-[300px] max-w-[60%] flex-shrink-0 py-2 px-2' : ''}
            ${!isConnected || viewMode === 'game' ? 'flex-1' : ''}
          `}
        >
          <div className={`${!isConnected || viewMode === 'game' ? 'max-w-2xl mx-auto py-4 px-4 pb-8' : ''}`}>
            {!isConnected && roomCode && (
              <div className="flex items-center justify-center py-2 px-4 mb-3 bg-avalon-navy/50 rounded-lg border border-avalon-dark-border">
                <VideoRoom roomCode={roomCode} seatNumbers={seatNumbers} inline />
              </div>
            )}
            <GameBoard gameId={gameId} />
          </div>
        </div>

        {isConnected && roomCode && (
          <div
            className={`
              ${viewMode === 'game' ? 'hidden' : 'flex-1 min-w-0 h-full'}
            `}
          >
            <VideoRoom roomCode={roomCode} seatNumbers={seatNumbers} fullscreen hideControls isManager={isManager} currentSpeaker={activeTimer.currentSpeaker} timerColor={activeTimer.timerColor} timerProgress={activeTimer.timerProgress} timeRemaining={activeTimer.timeRemaining} />
          </div>
        )}
      </div>
    </main>
  );
}
