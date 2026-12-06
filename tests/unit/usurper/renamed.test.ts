/**
 * The game with other names in names.yml: nothing on screen may still say the
 * old ones. This is what keeps names.yml the only place a name is written.
 */

import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';

const OTHER = vi.hoisted(() => ({
  game: { name: 'Lanterns', tagline: 'A dark hall and a few lights', story: 'The hall is dark.' },
  table: 'circle',
  roles: {
    loyalist: { one: 'Keeper', many: 'Keepers' },
    traitor: { one: 'Schemer', many: 'Schemers' },
    usurper: 'Pretender',
  },
  offices: { regent: 'Speaker', steward: 'Scribe' },
  edict: { one: 'decree', many: 'decrees', loyal: 'Fair', traitor: 'Foul' },
  unrest: 'the turmoil',
  votes: { aye: 'Yes', nay: 'No' },
  veto: 'refusal',
  powers: {
    inquiry: { name: 'Audit', act: 'audit', did: 'audited' },
    appointment: { name: 'Summons', act: 'summon', did: 'summoned' },
    foresight: { name: 'Omen' },
    execution: { name: 'Exile', act: 'exile', did: 'exiled' },
  },
}));

vi.mock('@/lib/usurper/names.yml', () => ({ default: OTHER }));

import { ActionPanel } from '@/components/usurper/ActionPanel';
import { Credit } from '@/components/usurper/Credit';
import { EdictTracks } from '@/components/usurper/EdictTracks';
import { GameLog } from '@/components/usurper/GameLog';
import { UsurperRules } from '@/components/usurper/UsurperRules';
import { UsurperTable } from '@/components/usurper/UsurperTable';
import { applyAction, createGame } from '@/lib/usurper/engine';
import {
  GAME_NAME,
  POWER_TEXT,
  ROLE_TEXT,
  RULE_ERROR_TEXT,
  WIN_REASON_TEXT,
  describeKnowledge,
  describePhase,
  describeRoles,
} from '@/lib/usurper/text';
import type { UsurperPhase, UsurperState, UsurperView } from '@/lib/usurper/types';
import { viewFor } from '@/lib/usurper/view';
import { players, randomMove, seededRandom } from './helpers';

/** The names the code itself goes by: none of them may reach the screen */
const OLD_NAMES =
  /\b(usurpers?|loyalists?|traitors?|regents?|regency|stewards?|edicts?|loyal|unrest|ayes?|nays?|veto\w*|inquir\w*|appoint\w*|foresight|execut\w*|look(ed)? into|council|throne)\b/i;

/** What a page shows a reader: its text, and the hints on its controls */
function shownText(html: string): string {
  const hints = [...html.matchAll(/(?:title|aria-label)="([^"]*)"/g)].map((match) => match[1]);
  return [html.replace(/<[^>]*>/g, ' '), ...hints].join(' ');
}

function expectNoOldName(text: string): void {
  const found = text.match(OLD_NAMES);
  if (found) {
    const at = found.index ?? 0;
    throw new Error(`"${found[0]}" is still written out: …${text.slice(Math.max(0, at - 60), at + 60)}…`);
  }
}

function render(element: ReactElement): string {
  return shownText(renderToStaticMarkup(element));
}

/** What changes with every move, as one player sees it: the header, the table and the controls */
function moment(view: UsurperView, selectedId: string | null): string {
  const selectableIds = view.phase === 'nomination' ? view.eligible_steward_ids : view.power_target_ids;
  const table = (showVotes: boolean) =>
    render(createElement(UsurperTable, { view, selectableIds, selectedId, onSelect: () => undefined, showVotes }));
  const phase = describePhase(view);
  return [
    phase.name,
    phase.description,
    render(
      createElement(ActionPanel, {
        view,
        selectedId,
        acting: false,
        actionError: null,
        act: async () => true,
      })
    ),
    table(false),
    // The same table while it shows the votes of the last election
    table(true),
  ].join(' ');
}

/** The board and the whole history of a game */
function boardAndHistory(view: UsurperView): string {
  return [
    render(createElement(EdictTracks, { board: view.board })),
    render(createElement(GameLog, { view, defaultOpen: true })),
  ].join(' ');
}

describe('with other names in names.yml', () => {
  it('names the game by the file', () => {
    expect(GAME_NAME).toBe('Lanterns');
  });

  it('writes the rules with them', () => {
    const rules = render(createElement(UsurperRules));
    expectNoOldName(rules);
    for (const name of ['Keepers', 'Schemers', 'Pretender', 'Speaker', 'Scribe', 'Fair decrees', 'Foul decrees']) {
      expect(rules).toContain(name);
    }
    for (const name of ['Yes or No', 'a refusal', 'an Audit', 'Summons', 'Omen', 'Exile', 'exiled']) {
      expect(rules).toContain(name);
    }
    // A name written with "the": kept in the sentences, left out of the heading
    expect(rules).toContain('adds one to the turmoil');
    expect(rules).toContain('The turmoil also returns to zero');
    expect(rules).toMatch(/Turmoil\s+Every government/);
    expect(rules).toContain('The hall is dark.');
    expect(rules).toContain('audit, summon or exile');
  });

  it('still credits the original game, in the same words', () => {
    const credit = renderToStaticMarkup(createElement(Credit));
    expect(credit).toContain('Secret Hitler');
    expect(credit).toContain('Mike Boxleiter, Tommy Maranges and Mac Schubert');
    expect(credit).toContain('href="https://www.secrethitler.com"');
    expect(credit).toContain('href="https://creativecommons.org/licenses/by-nc-sa/4.0/"');
    // No name from names.yml is part of it
    for (const name of ['Lanterns', 'Keeper', 'Schemer', 'Pretender', 'Speaker', 'Scribe', 'decree']) {
      expect(credit).not.toContain(name);
    }
    expect(render(createElement(UsurperRules))).toContain(shownText(credit));
  });

  it('writes the roles, powers, endings and refusals with them', () => {
    const texts = [
      ...Object.values(ROLE_TEXT).flatMap((role) => [role.name, role.goal]),
      ...Object.values(POWER_TEXT).flatMap((power) => [power.name, power.short, power.rule]),
      ...Object.values(WIN_REASON_TEXT),
      ...Object.values(RULE_ERROR_TEXT),
    ];
    for (let count = 5; count <= 10; count++) {
      texts.push(describeRoles(count));
      texts.push(describeKnowledge('loyalist', count), describeKnowledge('traitor', count));
      texts.push(describeKnowledge('usurper', count));
    }
    for (const text of texts) {
      expectNoOldName(text);
    }

    expect(describeRoles(5)).toBe('3 Keepers, 1 Schemer and the Pretender');
    expect(RULE_ERROR_TEXT.NOT_REGENT).toBe('Only the Speaker can do that');
    expect(RULE_ERROR_TEXT.VETO_NOT_ALLOWED).toBe("A refusal isn't possible now");
    expect(WIN_REASON_TEXT.usurper_executed).toBe('The Pretender was exiled.');
  });

  it('shows every moment of a game with them, to every seat', () => {
    const seenPhases = new Set<UsurperPhase>();
    const seenPowers = new Set<string>();
    const displayNames = Object.fromEntries(players(10).map((id, i) => [id, `Player${i + 1}`]));

    for (let game = 0; game < 12; game++) {
      const pick = seededRandom(game + 1);
      let state: UsurperState = createGame(players(5 + (game % 6)), pick);

      for (;;) {
        seenPhases.add(state.phase);
        if (state.power) seenPowers.add(state.power);

        // The two offices, someone else, and someone who is out of the game
        const viewers = new Set<string>([state.regentId]);
        if (state.stewardId) viewers.add(state.stewardId);
        const bystander = state.seating.find((id) => !viewers.has(id) && !state.dead.includes(id));
        if (bystander) viewers.add(bystander);
        if (state.dead.length > 0) viewers.add(state.dead[0]);

        for (const viewerId of viewers) {
          const view = viewFor(state, viewerId, { displayNames, connected: {}, abandoned: false });
          const pickable = view.phase === 'nomination' ? view.eligible_steward_ids : view.power_target_ids;
          expectNoOldName(moment(view, null));
          if (viewerId === state.regentId && pickable.length > 0) {
            expectNoOldName(moment(view, pickable[0]));
          }
        }

        if (state.phase === 'game_over') {
          const view = viewFor(state, state.regentId, { displayNames, connected: {}, abandoned: false });
          expectNoOldName(boardAndHistory(view));
          break;
        }
        const [playerId, action] = randomMove(state, pick);
        state = applyAction(state, playerId, action, pick);
      }
    }

    const board = viewFor(createGame(players(5), seededRandom()), 'p1', {
      displayNames,
      connected: {},
      abandoned: false,
    }).board;
    const tracks = render(createElement(EdictTracks, { board }));
    expect(tracks).toContain('Turmoil');
    expect(tracks).not.toMatch(/the turmoil/i);

    // The games together went through all there is to show
    expect([...seenPhases].sort()).toEqual(
      ['election', 'game_over', 'nomination', 'power', 'regent_discard', 'steward_enact', 'veto'].sort()
    );
    expect([...seenPowers].sort()).toEqual(['appointment', 'execution', 'foresight', 'inquiry']);
  });
});
