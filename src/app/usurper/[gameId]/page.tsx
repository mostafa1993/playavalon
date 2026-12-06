'use client';

/**
 * Usurper game page
 * The game beside the video call, in the same split layout as Avalon's.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { UsurperBoard } from '@/components/usurper/UsurperBoard';
import { VideoRoom } from '@/components/video';
import { ViewModeToggle } from '@/components/video/ViewModeToggle';
import { VideoControls } from '@/components/video/VideoControls';
import { ChatPanel } from '@/components/video/ChatPanel';
import { LayoutSwapButton } from '@/components/video/LayoutSwapButton';
import { EmojiReactions } from '@/components/video/EmojiReactions';
import { TimerButton } from '@/components/video/TimerButton';
import { useLiveKit } from '@/hooks/useLiveKit';
import { useHeartbeat } from '@/hooks/useHeartbeat';
import { useSpeakingTimer } from '@/hooks/useSpeakingTimer';
import { useUsurperGame } from '@/hooks/useUsurperGame';
import { useAuth } from '@/hooks/useAuth';
import { W } from '@/lib/usurper/names';

export default function UsurperGamePage() {
  const router = useRouter();
  const params = useParams();
  const gameId = params.gameId as string;
  const { user, loading: authLoading } = useAuth();
  const { isConnected, viewMode, isLayoutSwapped } = useLiveKit();
  const { game, loading, error, acting, actionError, act, sawGameEnd } = useUsurperGame(gameId);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push(`/login?returnTo=/usurper/${gameId}`);
    }
  }, [authLoading, user, router, gameId]);

  // Activity heartbeat for disconnect detection
  useHeartbeat({ enabled: !!user });

  const view = game?.view ?? null;
  const roomCode = game?.room_code ?? null;
  const isManager = game?.is_manager ?? false;

  // A video participant's identity is their player id. The keys only change
  // when a seat or a life does, not on every poll.
  const seatsKey = view ? view.players.map((p) => `${p.id}:${p.alive ? 1 : 0}`).join(',') : '';
  const { seatNumbers, speakerSeats } = useMemo(() => {
    const all = new Map<string, number>();
    const living = new Map<string, number>();
    for (const player of view?.players ?? []) {
      all.set(player.id, player.seat);
      // The executed don't speak: the living are numbered on their own, in seat order
      if (player.alive) living.set(player.id, living.size + 1);
    }
    return { seatNumbers: all, speakerSeats: living };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatsKey]);

  // Each round's talk starts and ends with the Regent
  const over = view?.phase === 'game_over';
  const timer = useSpeakingTimer({
    isManager,
    seatNumbers: view && !over ? speakerSeats : undefined,
    leaderIdentity: view && !over ? view.regent_id : undefined,
    questNumber: view?.round ?? 0,
  });

  // Manager shortcut: "T" starts the speaker's clock, or moves on while it runs
  const timeRemainingRef = useRef<number | null>(timer.timeRemaining);
  timeRemainingRef.current = timer.timeRemaining;
  const { startTimer, skipToNext } = timer;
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
      if (remaining !== null && remaining > 0) {
        skipToNext();
      } else {
        startTimer();
      }
    };
    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  }, [isManager, startTimer, skipToNext]);

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen flex-1 items-center justify-center bg-avalon-midnight">
        <div className="space-y-4 text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-avalon-gold/30 border-t-avalon-gold" />
          <p className="text-avalon-text-secondary">Taking your seat at the {W.table}...</p>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="flex min-h-screen flex-1 items-center justify-center bg-avalon-midnight p-6">
        <div className="card w-full max-w-md space-y-4 text-center">
          <AlertTriangle size={32} className="mx-auto text-avalon-gold" />
          <h2 className="font-display text-xl text-avalon-gold">Game not available</h2>
          <p className="text-avalon-text-secondary">{error ?? 'This game could not be opened.'}</p>
          <Link href="/" className="text-avalon-gold hover:underline">
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  const split = isConnected && viewMode === 'split';

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-avalon-midnight">
      {isConnected && (
        <div className={`fixed top-6 ${isLayoutSwapped && split ? 'left-4 origin-top-left' : 'right-4 origin-top-right'} md:scale-[1.15] flex items-center gap-2 md:gap-4 px-2 md:px-4 py-1.5 bg-avalon-midnight/60 backdrop-blur-md rounded-full border border-avalon-dark-border/50 z-50`}>
          <ViewModeToggle />
          <div className="flex items-center gap-2">
            <TimerButton
              onStart={timer.startTimer}
              onReset={timer.skipToNext}
              isRunning={timer.timeRemaining !== null && timer.timeRemaining > 0}
              isManager={isManager}
            />
            <LayoutSwapButton />
            <EmojiReactions />
            <ChatPanel />
            <VideoControls />
          </div>
        </div>
      )}

      <div className={`flex min-h-0 flex-1 ${isLayoutSwapped && split ? 'flex-row-reverse' : ''}`}>
        <div
          className={`
            overflow-y-auto transition-none
            ${isConnected && viewMode === 'video' ? 'hidden' : ''}
            ${split ? 'w-[35%] min-w-[300px] max-w-[60%] flex-shrink-0 py-2 px-2' : ''}
            ${!isConnected || viewMode === 'game' ? 'flex-1' : ''}
          `}
        >
          <div className={`${!isConnected || viewMode === 'game' ? 'mx-auto max-w-2xl px-4 py-4 pb-8' : ''}`}>
            {!isConnected && roomCode && (
              <div className="mb-3 flex items-center justify-center rounded-lg border border-avalon-dark-border bg-avalon-navy/50 px-4 py-2">
                <VideoRoom roomCode={roomCode} seatNumbers={seatNumbers} inline />
              </div>
            )}
            <UsurperBoard
              game={game}
              acting={acting}
              actionError={actionError}
              act={act}
              sawGameEnd={sawGameEnd}
            />
          </div>
        </div>

        {isConnected && roomCode && (
          <div className={viewMode === 'game' ? 'hidden' : 'h-full min-w-0 flex-1'}>
            <VideoRoom
              roomCode={roomCode}
              seatNumbers={seatNumbers}
              fullscreen
              hideControls
              isManager={isManager}
              currentSpeaker={timer.currentSpeaker}
              timerColor={timer.timerColor}
              timerProgress={timer.timerProgress}
              timeRemaining={timer.timeRemaining}
            />
          </div>
        )}
      </div>
    </main>
  );
}
