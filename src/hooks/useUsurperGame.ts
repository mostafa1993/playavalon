'use client';

/**
 * useUsurperGame hook
 * One player's view of a Usurper game, kept current, and their moves.
 *
 * The game is fetched every 2 seconds and whenever the server broadcasts that
 * it changed. A move answers with the game after it, so the mover's screen
 * doesn't wait for either.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase/client';
import {
  USURPER_CHANGED_EVENT,
  usurperChannelName,
  type UsurperAction,
  type UsurperGameResponse,
} from '@/lib/usurper/types';

const POLL_INTERVAL_MS = 2000;

interface UseUsurperGameResult {
  game: UsurperGameResponse | null;
  loading: boolean;
  /** Why the game couldn't be fetched */
  error: string | null;
  /** A move is being sent */
  acting: boolean;
  /** Why the last move was refused */
  actionError: string | null;
  /** Send a move. True when it was taken. */
  act: (action: UsurperAction) => Promise<boolean>;
  /**
   * This page saw the game in play and then saw it end. A page opened after
   * the end (a reload, a new tab) did not.
   */
  sawGameEnd: boolean;
}

export function useUsurperGame(gameId: string): UseUsurperGameResult {
  const [game, setGame] = useState<UsurperGameResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sawGameEnd, setSawGameEnd] = useState(false);
  const sawInPlayRef = useRef(false);

  /** Keep the newest game: a slow fetch must not put an older one back */
  const accept = useCallback((incoming: UsurperGameResponse) => {
    if (incoming.view.phase !== 'game_over') {
      sawInPlayRef.current = true;
    } else if (sawInPlayRef.current) {
      setSawGameEnd(true);
    }
    setGame((current) => (current && current.version > incoming.version ? current : incoming));
  }, []);

  const fetchGame = useCallback(async () => {
    try {
      const response = await fetch(`/api/usurper/${gameId}`, { cache: 'no-store' });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error?.message || 'Failed to fetch the game');
      }
      accept(body.data as UsurperGameResponse);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch the game');
    } finally {
      setLoading(false);
    }
  }, [gameId, accept]);

  useEffect(() => {
    void fetchGame();
    const interval = setInterval(() => {
      if (!document.hidden) void fetchGame();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (!document.hidden) void fetchGame();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchGame]);

  // The server says "changed" after every move; the message carries no game data
  useEffect(() => {
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(usurperChannelName(gameId))
      .on('broadcast', { event: USURPER_CHANGED_EVENT }, () => {
        void fetchGame();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [gameId, fetchGame]);

  const act = useCallback(
    async (action: UsurperAction): Promise<boolean> => {
      setActing(true);
      setActionError(null);
      try {
        const response = await fetch(`/api/usurper/${gameId}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) {
          setActionError(body?.error?.message || 'That move was refused');
          // The screen may be behind the game
          void fetchGame();
          return false;
        }
        accept(body.data as UsurperGameResponse);
        return true;
      } catch {
        setActionError('Network error');
        return false;
      } finally {
        setActing(false);
      }
    },
    [gameId, accept, fetchGame]
  );

  return { game, loading, error, acting, actionError, act, sawGameEnd };
}
