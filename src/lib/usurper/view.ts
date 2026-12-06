/**
 * Usurper: what one player may see of the game.
 *
 * The stored state holds every secret (roles, the deck, hands, ballots,
 * Inquiry results). The server sends each player this view of it and nothing
 * else.
 */

import { alivePlayers, canAskVeto, eligibleStewards, powerTargets } from './engine';
import { VETO_THRESHOLD, traitorTrack, usurperKnowsTraitors } from './setup';
import type { Edict, UsurperRole, UsurperState, UsurperView } from './types';

export interface ViewContext {
  displayNames: Record<string, string>;
  connected: Record<string, boolean>;
  /** The room closed before the game ended: it is over, with no winner */
  abandoned: boolean;
}

/** Whose roles this player knows: their own, and what their role was shown at the start */
export function knownRoles(state: UsurperState, viewerId: string): Record<string, UsurperRole> {
  const own = state.roles[viewerId];
  const known: Record<string, UsurperRole> = { [viewerId]: own };

  const seesTraitors =
    own === 'traitor' || (own === 'usurper' && usurperKnowsTraitors(state.seating.length));
  if (seesTraitors) {
    for (const id of state.seating) {
      if (state.roles[id] === 'traitor') known[id] = 'traitor';
    }
  }
  if (own === 'traitor') {
    for (const id of state.seating) {
      if (state.roles[id] === 'usurper') known[id] = 'usurper';
    }
  }
  return known;
}

/** The edicts this player holds or has just handed on; null for everyone else */
function visibleHand(state: UsurperState, viewerId: string): Edict[] | null {
  const isRegent = viewerId === state.regentId;
  const isSteward = viewerId === state.stewardId;
  if (state.phase === 'regent_discard' && isRegent) return [...state.hand];
  if (state.phase === 'steward_enact' && isSteward) return [...state.hand];
  // The Regent chose these two, so showing them again tells nothing new
  if (state.phase === 'veto' && (isRegent || isSteward)) return [...state.hand];
  return null;
}

export function viewFor(state: UsurperState, viewerId: string, context: ViewContext): UsurperView {
  if (!state.seating.includes(viewerId)) {
    throw new Error('The viewer is not in this game');
  }

  const over = state.phase === 'game_over' || context.abandoned;
  const roles = over ? state.roles : knownRoles(state, viewerId);
  const alive = alivePlayers(state);
  const inquired = new Set(state.inquiries.map((i) => i.targetId));
  const isRegent = viewerId === state.regentId;
  const inElection = state.phase === 'election';

  return {
    phase: over ? 'game_over' : state.phase,
    round: state.round,
    player_count: state.seating.length,
    players: state.seating.map((id, index) => ({
      id,
      display_name: context.displayNames[id] ?? 'Unknown',
      seat: index + 1,
      alive: !state.dead.includes(id),
      is_regent: id === state.regentId,
      is_steward: id === state.stewardId,
      has_voted: inElection && state.ballots[id] !== undefined,
      not_usurper: state.notUsurper.includes(id),
      inquired: inquired.has(id),
      is_connected: context.connected[id] ?? false,
      role: roles[id] ?? null,
    })),
    me: {
      id: viewerId,
      role: state.roles[viewerId],
      alive: !state.dead.includes(viewerId),
    },
    board: {
      loyal: state.loyalEnacted,
      traitor: state.traitorEnacted,
      unrest: state.unrest,
      deck_count: state.deck.length,
      discard_count: state.discard.length,
      powers: traitorTrack(state.seating.length),
      veto_unlocked: state.traitorEnacted >= VETO_THRESHOLD,
    },
    regent_id: state.regentId,
    steward_id: state.stewardId,
    eligible_steward_ids: !over && state.phase === 'nomination' ? eligibleStewards(state) : [],
    power_target_ids: over ? [] : powerTargets(state),
    power: over ? null : state.power,
    my_ballot: inElection ? (state.ballots[viewerId] ?? null) : null,
    ballots_cast: inElection ? alive.filter((id) => state.ballots[id]).length : 0,
    ballots_needed: alive.length,
    last_election: state.lastElection,
    hand: over ? null : visibleHand(state, viewerId),
    can_ask_veto: !over && viewerId === state.stewardId && canAskVeto(state),
    veto_refused: state.vetoRefused,
    foresight:
      !over && state.phase === 'power' && state.power === 'foresight' && isRegent
        ? state.deck.slice(0, 3)
        : null,
    my_inquiries: state.inquiries
      .filter((i) => i.regentId === viewerId)
      .map((i) => ({ target_id: i.targetId, allegiance: i.allegiance })),
    log: state.log,
    winner: state.winner,
    win_reason: state.winReason ?? (context.abandoned ? 'abandoned' : null),
  };
}
