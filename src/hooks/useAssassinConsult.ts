'use client';

/**
 * useAssassinConsult — the assassin phase in the voice room.
 *
 * The server keeps the Assassin's consultation with the evil team (a poll, or
 * a talk with one teammate: src/lib/domain/assassin-consult.ts) and says in
 * the game state what this player may see of it. This hook applies it here:
 *   - the microphone: closed for everyone through the assassin phase but the
 *     Assassin, the teammate picked for the talk while it runs (theirs opens
 *     by itself), and a table helper;
 *   - the countdown on the video tiles, in the shape useSpeakingTimer gives,
 *     so the page swaps one for the other: on the Assassin's tile, or on the
 *     picked teammate's;
 *   - the 'discussion-timer' messages in the voice room, from the manager's
 *     browser and the Assassin's: "running" when the teammate is picked,
 *     stopped when the talk's time is up. The room's ears (the AI players'
 *     hearing) and the reviewer listen to people between the two.
 *
 * There is nothing for the manager to start: the timer button is not shown in
 * this phase.
 */

import { useEffect, useRef } from 'react';
import { useLiveKit } from './useLiveKit';
import { useServerCountdown } from './useServerCountdown';
import { countdownColor, microphoneOpen } from '@/lib/domain/assassin-consult';
import type { AssassinPhaseState } from '@/types/game';

export const DISCUSSION_TIMER_TOPIC = 'discussion-timer';

/** The message the room's ears and the reviewer read (agents/shared/src/discussionListener.ts). */
interface DiscussionTimerMessage {
  startedAt: number | null;
  durationSec: number;
  running: boolean;
  assassinIdentity: string | null;
  partnerIdentity: string | null;
}

interface UseAssassinConsultOptions {
  /** The game's assassin phase as the server gives it; null outside that phase. */
  assassinPhase: AssassinPhaseState | null;
  isManager: boolean;
  /** The Assassin's identity in the voice room. */
  assassinIdentity: string | null;
  /** The picked teammate's identity in the voice room; null until one is picked. */
  partnerIdentity: string | null;
}

export interface UseAssassinConsultReturn {
  /** Whose tile carries the countdown: the picked teammate's, else the Assassin's. */
  currentSpeaker: string | null;
  /** Seconds left of the poll or the talk, or null when none runs. */
  timeRemaining: number | null;
  timerColor: 'green' | 'yellow' | 'red' | null;
  /** 0..1 for the ring. */
  timerProgress: number | null;
  /** Nothing to start or skip in this phase; here for the speaking timer's shape. */
  startTimer: () => void;
  skipToNext: () => void;
  running: boolean;
}

const nothing = () => {};

export function useAssassinConsult({
  assassinPhase,
  isManager,
  assassinIdentity,
  partnerIdentity,
}: UseAssassinConsultOptions): UseAssassinConsultReturn {
  const { room, isConnected, setMicLocked } = useLiveKit();

  const inPhase = assassinPhase !== null;
  const consult = assassinPhase?.consult ?? null;
  const open = consult !== null && !consult.closed;
  const leftMs = useServerCountdown(open ? consult.remaining_ms : null, open ? consult.mode : null);
  const running = open && leftMs !== null && leftMs > 0;
  const speaksAs = assassinPhase?.speaks_as ?? null;

  // The microphone: closed through the phase unless this player may speak.
  const maySpeak = microphoneOpen(speaksAs, running);
  useEffect(() => {
    setMicLocked(inPhase && !maySpeak);
  }, [inPhase, maySpeak, isConnected, setMicLocked]);
  useEffect(() => () => setMicLocked(false), [setMicLocked]);

  // The picked teammate's microphone opens by itself, once.
  const pickedAndLive = speaksAs === 'partner' && running;
  const openedRef = useRef(false);
  useEffect(() => {
    if (!pickedAndLive) {
      openedRef.current = false;
      return;
    }
    if (openedRef.current || !room || !isConnected) return;
    openedRef.current = true;
    room.localParticipant.setMicrophoneEnabled(true).catch((err) => {
      console.warn('[assassin-consult] could not open the microphone:', err);
    });
  }, [pickedAndLive, room, isConnected]);

  // The talk, announced in the voice room for the ears and the reviewer.
  const talkLive = consult?.mode === 'talk' && consult.talk?.partner_id != null && running;
  const announces = isManager || speaksAs === 'assassin';
  const announcedRef = useRef(false);
  const leftRef = useRef<number | null>(leftMs);
  leftRef.current = leftMs;
  useEffect(() => {
    if (!room || !isConnected || !announces) return;
    if (talkLive === announcedRef.current) return;
    announcedRef.current = talkLive;
    const message: DiscussionTimerMessage = talkLive
      ? {
          startedAt: Date.now(),
          durationSec: Math.ceil((leftRef.current ?? 0) / 1000),
          running: true,
          assassinIdentity,
          partnerIdentity,
        }
      : { startedAt: null, durationSec: 0, running: false, assassinIdentity, partnerIdentity };
    room.localParticipant
      .publishData(new TextEncoder().encode(JSON.stringify(message)), { topic: DISCUSSION_TIMER_TOPIC, reliable: true })
      .catch((err) => {
        console.warn('[assassin-consult] discussion-timer message failed:', err);
      });
  }, [talkLive, announces, room, isConnected, assassinIdentity, partnerIdentity]);

  if (!running || leftMs === null || consult === null) {
    return {
      currentSpeaker: null,
      timeRemaining: null,
      timerColor: null,
      timerProgress: null,
      startTimer: nothing,
      skipToNext: nothing,
      running: false,
    };
  }
  const share = leftMs / consult.duration_ms;
  return {
    currentSpeaker: partnerIdentity ?? assassinIdentity,
    timeRemaining: leftMs / 1000,
    timerColor: countdownColor(share),
    timerProgress: share,
    startTimer: nothing,
    skipToNext: nothing,
    running: true,
  };
}
