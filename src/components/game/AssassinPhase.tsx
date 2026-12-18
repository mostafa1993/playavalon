'use client';

/**
 * AssassinPhase Component
 *
 * Good has won 3 quests: the Assassin alone decides who Merlin is. Before
 * striking, the Assassin may consult the evil team once, one way or the other
 * (src/lib/domain/assassin-consult.ts): a 30-second poll, or a 50-second talk
 * with one teammate. Or neither: the strike is there from the start.
 *
 * Three views of it:
 *   - the Assassin: the choice, then the poll's answers or the teammate to
 *     pick, and the strike;
 *   - an evil teammate: the poll to answer, or "the Assassin is talking with
 *     you";
 *   - everyone: what the Assassin is doing, and the countdown.
 * Microphones are closed through this phase but the speakers'
 * (src/hooks/useAssassinConsult.ts).
 */

import { useState } from 'react';
import { useServerCountdown } from '@/hooks/useServerCountdown';
import { POLL_SECONDS, TALK_SECONDS } from '@/lib/domain/assassin-consult';
import type {
  AssassinConsultMode,
  AssassinConsultState,
  AssassinPhaseState,
  GamePlayer,
} from '@/types/game';

interface AssassinPhaseProps {
  gameId: string;
  players: GamePlayer[];
  assassinPhase: AssassinPhaseState;
  isAssassin: boolean;
  currentPlayerId: string;
  /** After any move here (a choice, a pick, an answer, the strike): read the game again. */
  onGuessSubmitted: () => void;
}

/** POST to one of the assassin routes; throws the server's message on a refusal. */
async function post(url: string, body: Record<string, unknown>): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.ok) return;
  const data = await response.json().catch(() => ({}));
  const error = data?.error;
  throw new Error((typeof error === 'string' ? error : error?.message) || 'Something went wrong');
}

export function AssassinPhase({
  gameId,
  players,
  assassinPhase,
  isAssassin,
  currentPlayerId,
  onGuessSubmitted,
}: AssassinPhaseProps) {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [pollChoiceId, setPollChoiceId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const consult = assassinPhase.consult;
  const open = consult !== null && !consult.closed;
  const leftMs = useServerCountdown(open ? consult.remaining_ms : null, open ? consult.mode : null);
  // Over here as soon as this browser's countdown ends; the server confirms on the next read.
  const running = open && leftMs !== null && leftMs > 0;
  const secondsLeft = running ? Math.ceil(leftMs / 1000) : 0;

  const nameOf = (id: string) => players.find((p) => p.id === id)?.display_name ?? 'Unknown';
  const iAmPartner = consult?.talk?.partner_id === currentPlayerId;

  const act = async (url: string, body: Record<string, unknown>) => {
    setIsSubmitting(true);
    setError(null);
    try {
      await post(url, body);
      onGuessSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      // Refused: the game moved on (time up, already chosen). Show where it is now.
      onGuessSubmitted();
    } finally {
      setIsSubmitting(false);
    }
  };

  const chooseConsult = (mode: AssassinConsultMode) => act(`/api/games/${gameId}/assassin-consult`, { mode });
  const pickPartner = (playerId: string) => act(`/api/games/${gameId}/assassin-consult/partner`, { player_id: playerId });
  const answerPoll = () => {
    if (!pollChoiceId) return;
    void act(`/api/games/${gameId}/assassin-consult/vote`, { suspect_id: pollChoiceId });
  };
  const strike = () => {
    if (!selectedPlayerId || !isAssassin) return;
    void act(`/api/games/${gameId}/assassin-guess`, { guessed_player_id: selectedPlayerId });
  };

  // The Assassin's candidates for the strike: everyone else.
  const strikeCandidates = players.filter((p) => p.id !== assassinPhase.assassin_id);
  // How many teammates named each player in the poll (the Assassin, once it is closed).
  const suggested = new Map<string, number>();
  for (const answer of consult?.poll?.results ?? []) {
    suggested.set(answer.suspect_id, (suggested.get(answer.suspect_id) ?? 0) + 1);
  }

  return (
    <div className="bg-gradient-to-br from-slate-900 to-purple-900 rounded-xl p-6 shadow-2xl border border-purple-500/30">
      {/* Header */}
      <div className="text-center mb-6">
        <div className="text-5xl mb-2">🗡️</div>
        <h2 className="text-2xl font-bold text-purple-300 mb-2">
          The Assassin&apos;s Gambit
        </h2>
        <p className="text-slate-300 text-sm">
          Good has won 3 quests, but the Assassin has one final chance...
        </p>
      </div>

      {/* What is happening, for everyone */}
      <div className="bg-slate-800/50 rounded-lg p-4 mb-6 border border-purple-500/20 text-center">
        {isAssassin ? (
          <>
            <p className="text-purple-200 font-semibold mb-2">You are the Assassin!</p>
            <p className="text-slate-300 text-sm">
              Identify Merlin to snatch victory from defeat. The decision is yours alone, and you
              only get one guess.
            </p>
          </>
        ) : (
          <>
            <p className="text-slate-200 font-semibold mb-2">
              {statusLine(assassinPhase.assassin_display_name, consult, running)}
            </p>
            <p className="text-slate-400 text-sm">
              Hold your breath. If the Assassin finds Merlin, Evil wins!
            </p>
          </>
        )}
        {running && consult && (
          <Countdown secondsLeft={secondsLeft} share={(leftMs ?? 0) / consult.duration_ms} />
        )}
        <p className="text-slate-500 text-xs mt-3">{microphoneNote(assassinPhase.speaks_as, iAmPartner && running)}</p>
      </div>

      {error && (
        <div className="bg-red-900/50 border border-red-500 rounded-lg p-3 mb-4 text-center">
          <p className="text-red-200 text-sm">{error}</p>
        </div>
      )}

      {/* An evil teammate: the poll to answer */}
      {!isAssassin && consult?.poll && (consult.poll.can_vote || consult.poll.my_vote_id) && (
        <div className="bg-slate-800/60 rounded-lg p-4 mb-6 border border-purple-400/40">
          {consult.poll.can_vote && running ? (
            <>
              <p className="text-purple-200 font-semibold text-center mb-1">
                The Assassin asks you: who is Merlin?
              </p>
              <p className="text-slate-400 text-xs text-center mb-3">
                One answer. Only the Assassin sees it.
              </p>
              <PlayerGrid
                players={players.filter((p) => consult.poll!.candidate_ids.includes(p.id))}
                selectedId={pollChoiceId}
                onSelect={setPollChoiceId}
                disabled={isSubmitting}
              />
              <button
                onClick={answerPoll}
                disabled={!pollChoiceId || isSubmitting}
                className={`w-full mt-3 py-2.5 px-4 rounded-lg font-bold transition-all ${
                  pollChoiceId && !isSubmitting
                    ? 'bg-purple-600 hover:bg-purple-500 text-white'
                    : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                }`}
              >
                {isSubmitting ? 'Sending...' : 'Send my answer'}
              </button>
            </>
          ) : consult.poll.my_vote_id ? (
            <p className="text-slate-200 text-sm text-center">
              You told the Assassin: <span className="font-semibold text-purple-200">{nameOf(consult.poll.my_vote_id)}</span>.
            </p>
          ) : (
            <p className="text-slate-400 text-sm text-center">The poll closed before you answered.</p>
          )}
        </div>
      )}

      {/* An evil teammate: picked for the talk */}
      {!isAssassin && iAmPartner && running && (
        <div className="bg-slate-800/60 rounded-lg p-4 mb-6 border border-purple-400/40 text-center">
          <p className="text-purple-200 font-semibold mb-1">The Assassin wants to talk with you</p>
          <p className="text-slate-300 text-sm">
            Your microphone is open: say who you think Merlin is, and why.
          </p>
        </div>
      )}

      {/* The Assassin: consult the team, once */}
      {isAssassin && assassinPhase.can_consult && (
        <div className="mb-6">
          <p className="text-slate-300 text-sm mb-3 text-center">
            Before you strike you may ask your team, once, one way or the other:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => chooseConsult('poll')}
              disabled={isSubmitting}
              className="p-4 rounded-lg border-2 border-slate-600 bg-slate-800/50 text-left hover:border-purple-400 hover:bg-slate-700/50 transition-all disabled:opacity-50"
            >
              <div className="text-2xl mb-1">🗳️</div>
              <div className="font-semibold text-purple-200">Poll the team</div>
              <div className="text-slate-400 text-xs mt-1">
                Every evil teammate names who they think Merlin is. {POLL_SECONDS} seconds, then you see
                the answers.
              </div>
            </button>
            <button
              onClick={() => chooseConsult('talk')}
              disabled={isSubmitting}
              className="p-4 rounded-lg border-2 border-slate-600 bg-slate-800/50 text-left hover:border-purple-400 hover:bg-slate-700/50 transition-all disabled:opacity-50"
            >
              <div className="text-2xl mb-1">🎙️</div>
              <div className="font-semibold text-purple-200">Talk to one teammate</div>
              <div className="text-slate-400 text-xs mt-1">
                Pick one evil teammate to unmute and talk with. {TALK_SECONDS} seconds in all, picking
                included.
              </div>
            </button>
          </div>
          <p className="text-slate-500 text-xs mt-3 text-center">Or strike right away, below.</p>
        </div>
      )}

      {/* The Assassin: the poll */}
      {isAssassin && consult?.poll && (
        <div className="bg-slate-800/60 rounded-lg p-4 mb-6 border border-purple-400/40">
          {consult.poll.results === null ? (
            <p className="text-slate-200 text-sm text-center">
              Your team is answering: {consult.poll.votes_in} of {consult.poll.voters_total} in.
            </p>
          ) : (
            <>
              <p className="text-purple-200 font-semibold text-center mb-2">Your team&apos;s answers</p>
              {consult.poll.results.length === 0 ? (
                <p className="text-slate-400 text-sm text-center">Nobody answered in time.</p>
              ) : (
                <ul className="space-y-1">
                  {consult.poll.results.map((answer) => (
                    <li key={answer.voter_id} className="flex items-center justify-between bg-slate-900/50 rounded px-3 py-1.5 text-sm">
                      <span className="text-slate-300">{answer.voter_display_name}</span>
                      <span className="text-slate-500 mx-2">suggests</span>
                      <span className="text-purple-200 font-semibold">{answer.suspect_display_name}</span>
                    </li>
                  ))}
                </ul>
              )}
              {consult.poll.results.length > 0 && consult.poll.results.length < consult.poll.voters_total && (
                <p className="text-slate-500 text-xs text-center mt-2">
                  {consult.poll.voters_total - consult.poll.results.length} did not answer in time.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* The Assassin: the talk */}
      {isAssassin && consult?.talk && (
        <div className="bg-slate-800/60 rounded-lg p-4 mb-6 border border-purple-400/40">
          {consult.talk.can_pick && consult.talk.teammates && running ? (
            <>
              <p className="text-purple-200 font-semibold text-center mb-1">
                Pick the teammate to talk with
              </p>
              <p className="text-slate-400 text-xs text-center mb-3">
                One only. Their microphone opens, and the clock keeps running.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {consult.talk.teammates.map((teammate) => (
                  <button
                    key={teammate.id}
                    onClick={() => pickPartner(teammate.id)}
                    disabled={isSubmitting}
                    className="p-3 rounded-lg border-2 border-slate-600 bg-slate-800/50 text-slate-200 hover:border-purple-400 hover:bg-slate-700/50 transition-all disabled:opacity-50"
                  >
                    <div className="text-2xl mb-1">🎙️</div>
                    <div className="font-medium text-sm truncate">{teammate.display_name}</div>
                  </button>
                ))}
              </div>
            </>
          ) : consult.talk.partner_id && running ? (
            <p className="text-slate-200 text-sm text-center">
              You are talking with{' '}
              <span className="font-semibold text-purple-200">{consult.talk.partner_display_name}</span>:
              their microphone is open.
            </p>
          ) : consult.talk.partner_id ? (
            <p className="text-slate-400 text-sm text-center">
              Your talk with {consult.talk.partner_display_name} is over. The decision is yours.
            </p>
          ) : (
            <p className="text-slate-400 text-sm text-center">
              The time to talk ran out before you picked a teammate. The decision is yours.
            </p>
          )}
        </div>
      )}

      {/* The Assassin: the strike */}
      {isAssassin && (
        <>
          <div className="mb-4">
            <p className="text-slate-300 text-sm mb-3 text-center">
              Select who you believe is Merlin:
            </p>
            <PlayerGrid
              players={strikeCandidates}
              selectedId={selectedPlayerId}
              onSelect={setSelectedPlayerId}
              disabled={isSubmitting}
              selectedIcon="🎯"
              badge={(id) => {
                const count = suggested.get(id);
                return count ? `${count} suggested` : null;
              }}
            />
          </div>

          <button
            onClick={strike}
            disabled={!selectedPlayerId || isSubmitting}
            className={`w-full py-3 px-4 rounded-lg font-bold text-lg transition-all ${
              selectedPlayerId && !isSubmitting
                ? 'bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white shadow-lg'
                : 'bg-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin">⚔️</span> Striking...
              </span>
            ) : (
              '⚔️ Strike! This is Merlin!'
            )}
          </button>
        </>
      )}

      {/* Waiting state (non-Assassin) */}
      {!isAssassin && (
        <div className="flex flex-col items-center justify-center py-8">
          <div className="relative">
            <div className="absolute inset-0 animate-ping opacity-25">
              <div className="w-16 h-16 rounded-full bg-purple-500"></div>
            </div>
            <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center">
              <span className="text-3xl animate-pulse">🗡️</span>
            </div>
          </div>
          <p className="mt-4 text-slate-400 text-sm animate-pulse">
            The Assassin is deliberating...
          </p>
        </div>
      )}
    </div>
  );
}

/** Whose microphone is open, as this player reads it. */
function microphoneNote(speaksAs: AssassinPhaseState['speaks_as'], talkingNow: boolean): string {
  if (speaksAs === 'assassin') return 'Every microphone but yours is closed while you decide.';
  if (talkingNow) return 'Your microphone is open until the talk ends.';
  if (speaksAs === 'helper') return 'You are a table helper: your microphone stays open.';
  return 'Microphones are closed while the Assassin decides.';
}

/** What the Assassin is doing, as the others read it. */
function statusLine(assassin: string, consult: AssassinConsultState | null, running: boolean): string {
  if (consult?.poll) {
    return running
      ? `${assassin} is asking the evil team who Merlin is (${consult.poll.votes_in} of ${consult.poll.voters_total} answered)...`
      : `${assassin} has the evil team's answers, and is choosing their target...`;
  }
  if (consult?.talk && running) {
    return consult.talk.partner_display_name
      ? `${assassin} is talking with ${consult.talk.partner_display_name}...`
      : `${assassin} is picking a teammate to talk with...`;
  }
  return `${assassin} is choosing their target...`;
}

function Countdown({ secondsLeft, share }: { secondsLeft: number; share: number }) {
  const color = share > 0.4 ? 'bg-emerald-400' : share > 0.2 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <div className="mt-3">
      <div className="text-2xl font-bold text-purple-100 tabular-nums">{secondsLeft}s</div>
      <div className="h-1.5 mt-1 rounded-full bg-slate-700 overflow-hidden">
        <div
          className={`h-full ${color} transition-[width] duration-200 ease-linear`}
          style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }}
        />
      </div>
    </div>
  );
}

function PlayerGrid({
  players,
  selectedId,
  onSelect,
  disabled,
  selectedIcon = '✅',
  badge,
}: {
  players: GamePlayer[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled: boolean;
  selectedIcon?: string;
  badge?: (id: string) => string | null;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {players.map((player) => {
        const note = badge?.(player.id) ?? null;
        return (
          <button
            key={player.id}
            onClick={() => onSelect(player.id)}
            disabled={disabled}
            className={`p-3 rounded-lg border-2 transition-all ${
              selectedId === player.id
                ? 'border-purple-500 bg-purple-900/50 text-purple-200'
                : 'border-slate-600 bg-slate-800/50 text-slate-300 hover:border-purple-400 hover:bg-slate-700/50'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <div className="text-2xl mb-1">{selectedId === player.id ? selectedIcon : '👤'}</div>
            <div className="font-medium text-sm truncate">{player.display_name}</div>
            {note && <div className="text-[10px] text-purple-300 mt-0.5">{note}</div>}
          </button>
        );
      })}
    </div>
  );
}
