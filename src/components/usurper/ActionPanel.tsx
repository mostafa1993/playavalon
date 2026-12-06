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
  /** The player picked in the seat list, for a nomination or a power */
  selectedId: string | null;
  acting: boolean;
  actionError: string | null;
  act: (action: UsurperAction) => Promise<boolean>;
}

const SILENCE = `The ${W.regent} and the ${W.steward} stay silent until ${a(W.edict)} is passed.`;

/**
 * What is happening now, and the controls of whoever has to move.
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

  let title: string;
  let body: React.ReactNode = null;
  let myMove = false;

  switch (view.phase) {
    case 'nomination': {
      if (iAmRegent) {
        myMove = true;
        title = `You are the ${W.regent}: name your ${W.steward}`;
        body = (
          <>
            <p className="text-sm text-avalon-text-secondary">
              Pick a player from the {W.table} below. Talk it over first: everyone votes on the pair.
            </p>
            <Button
              variant="primary"
              size="sm"
              disabled={!selectedId || acting}
              onClick={() => selectedId && act({ type: 'nominate', targetId: selectedId })}
            >
              {selectedName ? `Nominate ${selectedName}` : 'Pick a player'}
            </Button>
          </>
        );
      } else {
        title = `${regent} is the ${W.regent} and is choosing ${a(W.steward)}`;
      }
      break;
    }

    case 'election': {
      title = `Vote: ${regent} as ${W.regent}, ${steward} as ${W.steward}`;
      const crownRisk = view.board.traitor >= USURPER_CROWN_THRESHOLD;
      body = (
        <>
          {crownRisk && (
            <p className="text-sm font-semibold text-evil-light">
              If {steward} is the {W.usurper} and this vote passes, the {W.traitors} win.
            </p>
          )}
          {!view.me.alive ? (
            <p className="text-sm text-avalon-text-muted">You were {W.executed} and don’t vote.</p>
          ) : view.my_ballot ? (
            <p className="text-sm text-avalon-text-secondary">
              You voted <span className="font-bold uppercase">{BALLOT_NAME[view.my_ballot]}</span>.
            </p>
          ) : (
            <div className="flex gap-2">
              <Button variant="primary" size="sm" disabled={acting} onClick={() => act({ type: 'vote', ballot: 'aye' })}>
                {W.aye}
              </Button>
              <Button variant="danger" size="sm" disabled={acting} onClick={() => act({ type: 'vote', ballot: 'nay' })}>
                {W.nay}
              </Button>
            </div>
          )}
          <p className="text-xs text-avalon-text-muted">
            {view.ballots_cast} of {view.ballots_needed} have voted. Ballots are shown when everyone has.
          </p>
        </>
      );
      myMove = view.me.alive && !view.my_ballot;
      break;
    }

    case 'regent_discard': {
      if (iAmRegent && view.hand) {
        myMove = true;
        title = `Throw one ${W.edict} away`;
        body = (
          <>
            <p className="text-sm text-avalon-text-secondary">
              The other two go to {steward}. Don’t signal which ones: no talking with the {W.steward} until{' '}
              {a(W.edict)} is passed.
            </p>
            <div className="flex gap-2">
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
              size="sm"
              disabled={pickedIndex === null || acting}
              onClick={() => pickedIndex !== null && act({ type: 'discard', index: pickedIndex })}
            >
              {pickedIndex === null ? `Pick the ${W.edict} to discard` : 'Discard it'}
            </Button>
          </>
        );
      } else {
        title = `${regent} drew 3 ${W.edicts} and is throwing one away`;
        body = <p className="text-xs text-avalon-text-muted">{SILENCE}</p>;
      }
      break;
    }

    case 'steward_enact': {
      if (iAmSteward && view.hand) {
        myMove = true;
        title = `Pass one ${W.edict}`;
        body = (
          <>
            <p className="text-sm text-avalon-text-secondary">
              {view.veto_refused
                ? `${regent} refused the ${W.veto}. You must pass one of these.`
                : 'The other one is thrown away, face down.'}
            </p>
            <div className="flex gap-2">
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
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                disabled={pickedIndex === null || acting}
                onClick={() => pickedIndex !== null && act({ type: 'enact', index: pickedIndex })}
              >
                {pickedIndex === null ? `Pick the ${W.edict} to pass` : 'Pass it'}
              </Button>
              {view.can_ask_veto && (
                <Button variant="secondary" size="sm" disabled={acting} onClick={() => act({ type: 'ask_veto' })}>
                  Ask for {a(W.veto)}
                </Button>
              )}
            </div>
          </>
        );
      } else {
        title = `${steward} holds 2 ${W.edicts} and is passing one`;
        body = <p className="text-xs text-avalon-text-muted">{SILENCE}</p>;
      }
      break;
    }

    case 'veto': {
      if (iAmRegent) {
        myMove = true;
        title = `${steward} asks for ${a(W.veto)} on both ${W.edicts}`;
        body = (
          <>
            <p className="text-sm text-avalon-text-secondary">
              Accept, and both are thrown away: nothing passes and {W.unrest} grows by one. Refuse, and {steward} must
              pass one.
            </p>
            {view.hand && (
              <div className="flex gap-2">
                {view.hand.map((edict, i) => (
                  <EdictCard key={i} edict={edict} />
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Button variant="primary" size="sm" disabled={acting} onClick={() => act({ type: 'answer_veto', accept: true })}>
                Accept the {W.veto}
              </Button>
              <Button variant="secondary" size="sm" disabled={acting} onClick={() => act({ type: 'answer_veto', accept: false })}>
                Refuse
              </Button>
            </div>
          </>
        );
      } else {
        title = iAmSteward
          ? `You asked for ${a(W.veto)}. ${regent} is deciding`
          : `${steward} asked for ${a(W.veto)}. ${regent} is deciding`;
      }
      break;
    }

    case 'power': {
      const power = view.power;
      if (!power) {
        title = 'Waiting';
        break;
      }
      const text = POWER_TEXT[power];
      if (!iAmRegent) {
        title = `${regent} is using ${text.name}`;
        body = <p className="text-sm text-avalon-text-secondary">{text.rule}</p>;
        break;
      }

      myMove = true;
      title = `Your power: ${text.name}`;
      if (power === 'foresight') {
        body = (
          <>
            <p className="text-sm text-avalon-text-secondary">
              The next 3 {W.edicts} of the deck, from the top. Only you see them.
            </p>
            <div className="flex gap-2">
              {(view.foresight ?? []).map((edict, i) => (
                <EdictCard key={i} edict={edict} />
              ))}
            </div>
            <Button variant="primary" size="sm" disabled={acting} onClick={() => act({ type: 'use_power' })}>
              Done
            </Button>
          </>
        );
      } else {
        const verb = cap(NAMES.powers[power].act);
        body = (
          <>
            <p className="text-sm text-avalon-text-secondary">{text.rule}</p>
            <Button
              variant={power === 'execution' ? 'danger' : 'primary'}
              size="sm"
              disabled={!selectedId || acting}
              onClick={() => selectedId && act({ type: 'use_power', targetId: selectedId })}
            >
              {selectedName ? `${verb} ${selectedName}` : 'Pick a player below'}
            </Button>
          </>
        );
      }
      break;
    }

    default:
      title = 'The game is over';
  }

  return (
    <div
      className={`card space-y-3 p-4 ${myMove ? 'border-avalon-gold shadow-[0_0_0_1px_rgba(245,158,11,0.4)]' : ''}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-base font-bold text-avalon-text">{title}</h2>
        <span className="flex-shrink-0 text-xs text-avalon-text-muted">Round {view.round}</span>
      </div>
      {body}
      {actionError && <p className="text-sm text-evil-light">{actionError}</p>}

      {view.my_inquiries.length > 0 && (
        <div className="border-t border-avalon-dark-border/60 pt-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-avalon-text-muted">
            {W.inquiry} results (only you see this)
          </p>
          <ul className="mt-1 space-y-0.5 text-sm">
            {view.my_inquiries.map((inquiry) => (
              <li key={inquiry.target_id}>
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
