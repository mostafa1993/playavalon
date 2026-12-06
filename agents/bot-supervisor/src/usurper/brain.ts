/**
 * The Usurper bot's play: one move from what the bot may see of the game.
 *
 * It plays by rules, not by a model. A Loyalist passes Loyal edicts, votes
 * down players it has reason to suspect and executes the one it suspects
 * most. A Traitor passes Traitor edicts, backs its own side and tries to seat
 * the Usurper as Steward once three Traitor edicts are out. The Usurper plays
 * as a Loyalist would until late in the game.
 *
 * Suspicion comes from the public log (who sat in the governments that passed
 * which edict), from the bot's own Inquiries, and from what it handed its
 * Steward as Regent (BotMemory).
 */

import type { Edict, UsurperMove, UsurperView } from './types.js';

/** From this many Traitor edicts on, electing the Usurper as Steward ends the game */
const CROWN_THRESHOLD = 3;
/** From this many Traitor edicts on, the Usurper stops playing as a Loyalist */
const USURPER_SHOWS_HAND = 4;
/** Governments that have failed in a row when the next failure passes the top edict by itself */
const UNREST_BEFORE_CHAOS = 2;
/** A suspicion this high or low is knowledge, not a guess */
const CERTAIN = 5;

/** What the bot keeps between moves, beyond what the game shows it */
export interface BotMemory {
  /** The two edicts it handed its Steward as Regent, by round */
  passed: Record<number, Edict[]>;
}

export function newMemory(): BotMemory {
  return { passed: {} };
}

type Rng = () => number;

/** The move this bot should make now, or null when it has none to make */
export function decideMove(view: UsurperView, memory: BotMemory, rng: Rng): UsurperMove | null {
  const me = view.me;
  if (!me.alive || view.phase === 'game_over') return null;

  const isRegent = view.regent_id === me.id;
  const isSteward = view.steward_id === me.id;

  switch (view.phase) {
    case 'nomination':
      if (!isRegent || view.eligible_steward_ids.length === 0) return null;
      return { type: 'nominate', targetId: chooseSteward(view, memory, rng) };

    case 'election':
      if (view.my_ballot) return null;
      return { type: 'vote', ballot: rng() < ayeChance(view, memory) ? 'aye' : 'nay' };

    case 'regent_discard': {
      if (!isRegent || !view.hand) return null;
      const unwanted = view.hand.findIndex((edict) => edict !== wantedEdict(view));
      return { type: 'discard', index: unwanted === -1 ? 0 : unwanted };
    }

    case 'steward_enact': {
      if (!isSteward || !view.hand) return null;
      const wants = wantedEdict(view);
      const wanted = view.hand.indexOf(wants);
      if (wanted === -1) {
        return view.can_ask_veto ? { type: 'ask_veto' } : { type: 'enact', index: 0 };
      }
      // An early Traitor sometimes passes the Loyal edict it was handed, to keep its cover
      const other = view.hand.findIndex((edict) => edict !== wants);
      const keepsCover =
        me.role === 'traitor' && other !== -1 && view.board.traitor < CROWN_THRESHOLD && rng() < 0.25;
      return { type: 'enact', index: keepsCover ? other : wanted };
    }

    case 'veto':
      if (!isRegent || !view.hand) return null;
      // Agree when neither edict is one this bot wants passed
      return { type: 'answer_veto', accept: !view.hand.includes(wantedEdict(view)) };

    case 'power':
      if (!isRegent || !view.power) return null;
      if (view.power === 'foresight') return { type: 'use_power' };
      if (view.power_target_ids.length === 0) return null;
      return { type: 'use_power', targetId: choosePowerTarget(view, memory, rng) };

    default:
      return null;
  }
}

/** Call with the move just sent and the view it was decided on */
export function remember(memory: BotMemory, view: UsurperView, move: UsurperMove): void {
  if (move.type === 'discard' && view.hand) {
    memory.passed[view.round] = view.hand.filter((_, index) => index !== move.index);
  }
}

/** The edict this bot wants on the table now */
function wantedEdict(view: UsurperView): Edict {
  const { role } = view.me;
  if (role === 'traitor') return 'traitor';
  if (role === 'usurper' && view.board.traitor >= USURPER_SHOWS_HAND) return 'traitor';
  return 'loyal';
}

/** The others whose role this bot was shown: its own side */
function allies(view: UsurperView): Set<string> {
  return new Set(view.players.filter((p) => p.role !== null && p.id !== view.me.id).map((p) => p.id));
}

/**
 * How much this bot suspects each other player of being a Traitor: above 0
 * suspected, below 0 trusted, beyond CERTAIN either way known.
 */
export function suspicions(view: UsurperView, memory: BotMemory): Map<string, number> {
  const me = view.me.id;
  const score = new Map<string, number>(view.players.filter((p) => p.id !== me).map((p) => [p.id, 0]));
  const add = (id: string | null | undefined, amount: number) => {
    if (id && score.has(id)) score.set(id, score.get(id)! + amount);
  };

  for (const entry of view.log) {
    if (entry.type !== 'enacted' || entry.by !== 'government' || !entry.edict) continue;
    const passed = memory.passed[entry.round];

    if (entry.edict === 'loyal') {
      add(entry.regentId, -1);
      add(entry.stewardId, -1);
      continue;
    }

    add(entry.regentId, 1);
    if (entry.regentId === me && passed) {
      // This bot knows what its Steward had to choose from
      add(entry.stewardId, passed.includes('loyal') ? 2 * CERTAIN : 0);
    } else {
      add(entry.stewardId, 1);
    }
    // A Loyalist Steward passes a Traitor edict only when handed two of them,
    // which a Traitor Regent arranges three times as often as the deck does
    if (entry.stewardId === me && view.me.role === 'loyalist') add(entry.regentId, 2);
  }

  for (const inquiry of view.my_inquiries) {
    add(inquiry.target_id, inquiry.allegiance === 'traitor' ? 2 * CERTAIN : -2 * CERTAIN);
  }
  return score;
}

/** The candidate with the highest score; equal scores are settled at random */
function best(candidates: string[], score: (id: string) => number, rng: Rng): string {
  let chosen = candidates[0]!;
  let top = -Infinity;
  for (const id of candidates) {
    const value = score(id) + rng() * 0.5;
    if (value > top) {
      top = value;
      chosen = id;
    }
  }
  return chosen;
}

function pick<T>(items: T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)]!;
}

function chooseSteward(view: UsurperView, memory: BotMemory, rng: Rng): string {
  const candidates = view.eligible_steward_ids;
  const suspicion = suspicions(view, memory);
  const crownOpen = view.board.traitor >= CROWN_THRESHOLD;
  const player = (id: string) => view.players.find((p) => p.id === id);

  if (view.me.role === 'traitor') {
    const usurper = candidates.find((id) => player(id)?.role === 'usurper');
    if (usurper && crownOpen && rng() < 0.8) return usurper;
    const traitors = candidates.filter((id) => player(id)?.role === 'traitor');
    if (traitors.length > 0 && rng() < 0.6) return pick(traitors, rng);
  }

  // The player a Loyalist would name: the least suspected, and once the crown
  // is open one the table knows is not the Usurper
  return best(
    candidates,
    (id) => -(suspicion.get(id) ?? 0) + (crownOpen && player(id)?.not_usurper ? 1 : 0),
    rng
  );
}

/** How likely this bot is to vote for the pair on the table */
function ayeChance(view: UsurperView, memory: BotMemory): number {
  const me = view.me;
  const regent = view.regent_id;
  const nominee = view.steward_id;
  if (regent === me.id || nominee === me.id) return 1;

  const side = allies(view);
  const crownOpen = view.board.traitor >= CROWN_THRESHOLD;
  const nomineePlayer = view.players.find((p) => p.id === nominee);

  if (me.role === 'traitor') {
    if (nomineePlayer?.role === 'usurper' && crownOpen) return 1;
    return side.has(regent) || (nominee !== null && side.has(nominee)) ? 0.9 : 0.65;
  }
  // The Usurper at a small table knows its Traitor
  if (me.role === 'usurper' && (side.has(regent) || (nominee !== null && side.has(nominee)))) return 0.9;

  const suspicion = suspicions(view, memory);
  const ofRegent = suspicion.get(regent) ?? 0;
  const ofNominee = nominee ? (suspicion.get(nominee) ?? 0) : 0;
  if (ofRegent >= CERTAIN || ofNominee >= CERTAIN) return 0.03;

  const pair = ofRegent + ofNominee;
  let chance = pair < 0 ? 0.9 : 0.8 - 0.2 * pair;
  // A suspected Steward could be the Usurper, and that vote would end the game
  if (crownOpen && !nomineePlayer?.not_usurper) chance -= ofNominee > 0 ? 0.45 : 0.15;
  // One more failed government passes the top edict by itself, from a deck that is mostly Traitor
  if (view.board.unrest >= UNREST_BEFORE_CHAOS) chance += 0.25;
  return Math.min(0.97, Math.max(0.05, chance));
}

function choosePowerTarget(view: UsurperView, memory: BotMemory, rng: Rng): string {
  const targets = view.power_target_ids;
  const side = allies(view);
  const strangers = targets.filter((id) => !side.has(id));
  const suspicion = suspicions(view, memory);
  const of = (id: string) => suspicion.get(id) ?? 0;

  if (view.me.role === 'traitor') {
    if (view.power === 'appointment') {
      // The next Regent: a fellow Traitor, who can then name the Usurper
      const traitors = targets.filter((id) => view.players.find((p) => p.id === id)?.role === 'traitor');
      if (traitors.length > 0) return pick(traitors, rng);
    }
    // Never look into, or execute, its own side
    return pick(strangers.length > 0 ? strangers : targets, rng);
  }

  const open = strangers.length > 0 ? strangers : targets;
  switch (view.power) {
    case 'inquiry': {
      // Look into the most suspected player whose side it doesn't know yet
      const unknown = open.filter((id) => Math.abs(of(id)) < CERTAIN);
      return best(unknown.length > 0 ? unknown : open, of, rng);
    }
    case 'appointment':
      return best(open, (id) => -of(id), rng);
    default:
      // Execution: the most suspected
      return best(open, of, rng);
  }
}
