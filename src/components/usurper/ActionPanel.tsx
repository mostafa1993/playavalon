'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { USURPER_CROWN_THRESHOLD } from '@/lib/usurper/setup';
import { NAMES, W, a, cap } from '@/lib/usurper/names';
import { ALLEGIANCE_NAME, BALLOT_NAME, POWER_TEXT } from '@/lib/usurper/text';
import type { UsurperAction, UsurperView } from '@/lib/usurper/types';
import { EdictCard } from './EdictCard';

interface ActionPanelProps {
  view: UsurperView;
  /** The player picked at the table, for a nomination or a power */
  selectedId: string | null;
  acting: boolean;
  actionError: string | null;
  act: (action: UsurperAction) => Promise<boolean>;
}

const SILENCE = `The ${W.regent} and the ${W.steward} stay silent until ${a(W.edict)} is passed.`;

const hint = 'text-sm text-avalon-silver/60';
const waiting = 'text-avalon-silver/60 animate-pulse';

/**
 * Under the table: what is happening now, and the controls of whoever has to
 * move. Laid out like Avalon's panels (TeamProposal, VotingPanel).
 */
export function ActionPanel({ view, selectedId, acting, actionError, act }: ActionPanelProps) {
  // The edict picked in hand, by its place
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  useEffect(() => {
    setPickedIndex(null);
  }, [view.phase, view.round]);

  const name = (id: string | null) => view.players.find((p) => p.id === id)?.display_name ?? 'Someone';
  const regent = name(view.regent_id);
  const steward = name(view.steward_id);
  const iAmRegent = view.me.id === view.regent_id;
  const iAmSteward = view.me.id === view.steward_id;
  const selectedName = selectedId ? name(selectedId) : null;

  let body: React.ReactNode;

  switch (view.phase) {
    case 'nomination': {
      body = iAmRegent ? (
        <>
          <p className={hint}>
            You are the {W.regent}: pick your {W.steward} at the table. Talk it over first: everyone votes on the
            pair.
          </p>
          <Button
            variant="primary"
            disabled={!selectedId || acting}
            isLoading={acting}
            onClick={() => selectedId && act({ type: 'nominate', targetId: selectedId })}
          >
            {selectedName ? `Nominate ${selectedName}` : 'Pick a player'}
          </Button>
        </>
      ) : (
        <p className={waiting}>
          Waiting for {regent} to name {a(W.steward)}...
        </p>
      );
      break;
    }

    case 'election': {
      const crownRisk = view.board.traitor >= USURPER_CROWN_THRESHOLD;
      body = (
        <>
          <p className="text-sm text-avalon-silver/80">
            {regent} as {W.regent}, {steward} as {W.steward}
          </p>
          {crownRisk && (
            <p className="text-sm font-semibold text-red-400">
              If {steward} is the {W.usurper} and this vote passes, the {W.traitors} win.
            </p>
          )}

          {/* Vote progress */}
          <div className="w-full">
            <p className={`${hint} mb-2`}>
              {view.ballots_cast} / {view.ballots_needed} votes submitted
            </p>
            <div className="mx-auto h-2 w-full max-w-xs overflow-hidden rounded-full bg-avalon-dark-blue">
              <div
                className="h-full bg-gradient-to-r from-avalon-gold to-amber-500 transition-all duration-300"
                style={{ width: `${(view.ballots_cast / view.ballots_needed) * 100}%` }}
              />
            </div>
          </div>

          {!view.me.alive ? (
            <p className={hint}>You were {W.executed} and don’t vote.</p>
          ) : view.my_ballot ? (
            <div>
              <p className="text-avalon-silver/80">
                You voted:{' '}
                <span className={view.my_ballot === 'aye' ? 'text-emerald-400' : 'text-red-400'}>
                  {view.my_ballot === 'aye' ? '👍' : '👎'} {BALLOT_NAME[view.my_ballot]}
                </span>
              </p>
              <p className={`${waiting} mt-2 text-sm`}>Waiting for others to vote...</p>
            </div>
          ) : (
            <div className="flex justify-center gap-4">
              <Button
                variant="primary"
                disabled={acting}
                isLoading={acting}
                onClick={() => act({ type: 'vote', ballot: 'aye' })}
                className="min-w-[120px] !bg-emerald-600 hover:!bg-emerald-500"
              >
                👍 {W.aye}
              </Button>
              <Button
                variant="primary"
                disabled={acting}
                isLoading={acting}
                onClick={() => act({ type: 'vote', ballot: 'nay' })}
                className="min-w-[120px] !bg-red-600 hover:!bg-red-500"
              >
                👎 {W.nay}
              </Button>
            </div>
          )}
        </>
      );
      break;
    }

    case 'regent_discard': {
      body =
        iAmRegent && view.hand ? (
          <>
            <p className={hint}>
              Throw one {W.edict} away: the other two go to {steward}. Don’t signal which ones: no talking with the{' '}
              {W.steward} until {a(W.edict)} is passed.
            </p>
            <div className="flex justify-center gap-2">
              {view.hand.map((edict, i) => (
                <EdictCard
                  key={i}
                  edict={edict}
                  selected={pickedIndex === i}
                  onClick={() => setPickedIndex(i)}
                  disabled={acting}
                />
              ))}
            </div>
            <Button
              variant="primary"
              disabled={pickedIndex === null || acting}
              isLoading={acting}
              onClick={() => pickedIndex !== null && act({ type: 'discard', index: pickedIndex })}
            >
              {pickedIndex === null ? `Pick the ${W.edict} to discard` : 'Discard it'}
            </Button>
          </>
        ) : (
          <>
            <p className={waiting}>
              {regent} drew 3 {W.edicts} and is throwing one away...
            </p>
            <p className="text-xs text-avalon-silver/50">{SILENCE}</p>
          </>
        );
      break;
    }

    case 'steward_enact': {
      body =
        iAmSteward && view.hand ? (
          <>
            <p className={hint}>
              {view.veto_refused
                ? `${regent} refused the ${W.veto}. You must pass one of these.`
                : `Pass one ${W.edict}: the other one is thrown away, face down.`}
            </p>
            <div className="flex justify-center gap-2">
              {view.hand.map((edict, i) => (
                <EdictCard
                  key={i}
                  edict={edict}
                  selected={pickedIndex === i}
                  onClick={() => setPickedIndex(i)}
                  disabled={acting}
                />
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="primary"
                disabled={pickedIndex === null || acting}
                isLoading={acting}
                onClick={() => pickedIndex !== null && act({ type: 'enact', index: pickedIndex })}
              >
                {pickedIndex === null ? `Pick the ${W.edict} to pass` : 'Pass it'}
              </Button>
              {view.can_ask_veto && (
                <Button variant="secondary" disabled={acting} onClick={() => act({ type: 'ask_veto' })}>
                  Ask for {a(W.veto)}
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            <p className={waiting}>
              {steward} holds 2 {W.edicts} and is passing one...
            </p>
            <p className="text-xs text-avalon-silver/50">{SILENCE}</p>
          </>
        );
      break;
    }

    case 'veto': {
      body = iAmRegent ? (
        <>
          <p className={hint}>
            {steward} asks for {a(W.veto)} on both {W.edicts}. Accept, and both are thrown away: nothing passes and{' '}
            {W.unrest} grows by one. Refuse, and {steward} must pass one.
          </p>
          {view.hand && (
            <div className="flex justify-center gap-2">
              {view.hand.map((edict, i) => (
                <EdictCard key={i} edict={edict} />
              ))}
            </div>
          )}
          <div className="flex justify-center gap-4">
            <Button
              variant="primary"
              disabled={acting}
              onClick={() => act({ type: 'answer_veto', accept: true })}
              className="min-w-[120px]"
            >
              Accept the {W.veto}
            </Button>
            <Button
              variant="secondary"
              disabled={acting}
              onClick={() => act({ type: 'answer_veto', accept: false })}
              className="min-w-[120px]"
            >
              Refuse
            </Button>
          </div>
        </>
      ) : (
        <p className={waiting}>
          {iAmSteward ? 'You' : steward} asked for {a(W.veto)}. {regent} is deciding...
        </p>
      );
      break;
    }

    case 'power': {
      const power = view.power;
      if (!power) {
        body = <p className={waiting}>Waiting...</p>;
        break;
      }
      const text = POWER_TEXT[power];
      if (!iAmRegent) {
        body = (
          <>
            <p className={waiting}>
              {regent} is using {text.name}...
            </p>
            <p className={hint}>{text.rule}</p>
          </>
        );
        break;
      }

      if (power === 'foresight') {
        body = (
          <>
            <p className={hint}>
              Your power, {text.name}: the next 3 {W.edicts} of the deck, from the top. Only you see them.
            </p>
            <div className="flex justify-center gap-2">
              {(view.foresight ?? []).map((edict, i) => (
                <EdictCard key={i} edict={edict} />
              ))}
            </div>
            <Button variant="primary" disabled={acting} isLoading={acting} onClick={() => act({ type: 'use_power' })}>
              Done
            </Button>
          </>
        );
      } else {
        const verb = cap(NAMES.powers[power].act);
        body = (
          <>
            <p className={hint}>
              Your power, {text.name}: pick a player at the table. {text.rule}
            </p>
            <Button
              variant={power === 'execution' ? 'danger' : 'primary'}
              disabled={!selectedId || acting}
              isLoading={acting}
              onClick={() => selectedId && act({ type: 'use_power', targetId: selectedId })}
            >
              {selectedName ? `${verb} ${selectedName}` : 'Pick a player'}
            </Button>
          </>
        );
      }
      break;
    }

    default:
      body = <p className={hint}>The game is over.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-3 text-center">{body}</div>

      {actionError && <p className="text-center text-sm text-red-400">{actionError}</p>}

      {view.my_inquiries.length > 0 && (
        <div className="border-t border-avalon-silver/10 pt-3 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-avalon-silver/60">
            {W.inquiry} results (only you see this)
          </p>
          <ul className="mt-1 space-y-0.5 text-sm">
            {view.my_inquiries.map((inquiry) => (
              <li key={inquiry.target_id} className="text-avalon-silver/80">
                {name(inquiry.target_id)}:{' '}
                <span className={`font-bold ${inquiry.allegiance === 'loyal' ? 'text-good-light' : 'text-evil-light'}`}>
                  {ALLEGIANCE_NAME[inquiry.allegiance]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
