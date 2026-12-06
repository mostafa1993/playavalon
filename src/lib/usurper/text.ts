/**
 * Usurper: what the game says on screen. The names (roles, offices, edicts,
 * powers) come from names.yml; the sentences here are built around them.
 */

import type { RuleErrorCode } from './engine';
import { NAMES, W, a, cap } from './names';
import { roleCounts } from './setup';
import type {
  Allegiance,
  Ballot,
  Edict,
  LogEntry,
  Power,
  UsurperRole,
  UsurperTeam,
  UsurperView,
} from './types';

export const GAME_NAME = NAMES.game.name;
export const GAME_TAGLINE = NAMES.game.tagline;
export const GAME_STORY = NAMES.game.story;

export const ROLE_TEXT: Record<UsurperRole, { name: string; team: UsurperTeam; goal: string }> = {
  loyalist: {
    name: W.loyalist,
    team: 'loyalists',
    goal: `Pass 5 ${W.loyalEdicts}, or find the ${W.usurper} and have them ${W.executed}.`,
  },
  traitor: {
    name: W.traitor,
    team: 'traitors',
    goal: `Pass 6 ${W.traitorEdicts}, or get the ${W.usurper} elected ${W.steward} once 3 ${W.traitorEdicts} are on the board.`,
  },
  usurper: {
    name: W.usurper,
    team: 'traitors',
    goal: `Look like ${a(W.loyalist)}. If you are elected ${W.steward} once 3 ${W.traitorEdicts} are on the board, the ${W.traitors} win. If you are ${W.executed}, they lose.`,
  },
};

export const TEAM_NAME: Record<UsurperTeam, string> = {
  loyalists: W.loyalists,
  traitors: W.traitors,
};

export const EDICT_NAME: Record<Edict, string> = {
  loyal: NAMES.edict.loyal,
  traitor: NAMES.edict.traitor,
};

/** The side an Inquiry shows a player to be on */
export const ALLEGIANCE_NAME: Record<Allegiance, string> = {
  loyal: W.loyalist,
  traitor: W.traitor,
};

export const BALLOT_NAME: Record<Ballot, string> = {
  aye: W.aye,
  nay: W.nay,
};

export const POWER_TEXT: Record<Power, { name: string; short: string; rule: string }> = {
  inquiry: {
    name: W.inquiry,
    short: 'Learn which side a player is on',
    rule: `The ${W.regent} secretly learns which side one player is on: ${W.loyalist} or ${W.traitor}. The ${W.usurper} shows as ${a(W.traitor)}. The ${W.regent} may share the result, lie about it or say nothing. Nobody is looked at twice in a game.`,
  },
  appointment: {
    name: W.appointment,
    short: `Name the next ${W.regent}`,
    rule: `The ${W.regent} names any other player as the next ${W.regent}, even one who is barred from being ${W.steward}. Nobody is skipped: after that round, the office returns to the player on the left of the ${W.regent} who used this power, so a player can be ${W.regent} twice in a row.`,
  },
  foresight: {
    name: W.foresight,
    short: `See the next 3 ${W.edicts}`,
    rule: `The ${W.regent} secretly looks at the top 3 ${W.edicts} of the deck. They stay in the same order.`,
  },
  execution: {
    name: W.execution,
    short: `${cap(W.execute)} a player`,
    rule: `The ${W.regent} picks one player to ${W.execute}: they are out of the game and may not speak, vote or hold office. If it was the ${W.usurper}, the ${W.loyalists} win at once. Otherwise the table is not told which side they were on.`,
  },
};

export const WIN_REASON_TEXT: Record<NonNullable<UsurperView['win_reason']>, string> = {
  loyal_edicts: `Five ${W.loyalEdicts} were passed.`,
  usurper_executed: `The ${W.usurper} was ${W.executed}.`,
  traitor_edicts: `Six ${W.traitorEdicts} were passed.`,
  usurper_crowned: `The ${W.usurper} was elected ${W.steward}.`,
  abandoned: 'The room closed before the game ended.',
};

/** What a player is told when the rules refuse their move */
export const RULE_ERROR_TEXT: Record<RuleErrorCode, string> = {
  GAME_OVER: 'The game is over',
  NOT_IN_GAME: 'You are not in this game',
  EXECUTED: `You were ${W.executed} and are out of the game`,
  WRONG_PHASE: "That move isn't possible right now",
  NOT_REGENT: `Only the ${W.regent} can do that`,
  NOT_STEWARD: `Only the ${W.steward} can do that`,
  STEWARD_BARRED: `That player can't be ${W.steward} this round`,
  INVALID_TARGET: "You can't choose that player",
  NOT_IN_HAND: `Choose one of the ${W.edicts} in hand`,
  INVALID_BALLOT: `Vote ${W.aye} or ${W.nay}`,
  ALREADY_VOTED: 'You have already voted',
  VETO_NOT_ALLOWED: `${cap(a(W.veto))} isn't possible now`,
  INVALID_VETO_ANSWER: `Accept or refuse the ${W.veto}`,
  UNKNOWN_MOVE: 'Unknown move',
};

/** "3 Loyalists, 1 Traitor and the Usurper" */
export function describeRoles(playerCount: number): string {
  const { loyalists, traitors } = roleCounts(playerCount);
  return `${loyalists} ${W.loyalists}, ${traitors} ${traitors === 1 ? W.traitor : W.traitors} and the ${W.usurper}`;
}

/** What a player was shown about the others when the game began */
export function describeKnowledge(role: UsurperRole, playerCount: number): string {
  if (role === 'loyalist') {
    return 'You know nobody else’s role.';
  }
  if (role === 'traitor') {
    return playerCount <= 6
      ? `You know who the ${W.usurper} is, and the ${W.usurper} knows you.`
      : `You know the other ${W.traitors} and the ${W.usurper}. The ${W.usurper} doesn’t know who you are.`;
  }
  return playerCount <= 6
    ? `You and the ${W.traitor} know each other.`
    : `You don’t know who the ${W.traitors} are. They know you.`;
}

/** One line of the game's history */
export function describeLogEntry(entry: LogEntry, name: (playerId: string) => string): string {
  switch (entry.type) {
    case 'nominated':
      return `${name(entry.regentId)} named ${name(entry.stewardId)} as ${W.steward}.`;
    case 'election': {
      const ballots = Object.values(entry.ballots);
      const ayes = ballots.filter((b) => b === 'aye').length;
      const tally = `${ayes} ${W.aye}, ${ballots.length - ayes} ${W.nay}`;
      return entry.passed
        ? `The ${W.table} elected ${name(entry.regentId)} and ${name(entry.stewardId)} (${tally}).`
        : `The ${W.table} rejected ${name(entry.regentId)} and ${name(entry.stewardId)} (${tally}).`;
    }
    case 'not_usurper':
      return `${name(entry.playerId)} took office and is not the ${W.usurper}.`;
    case 'enacted': {
      const passed = a(`${EDICT_NAME[entry.edict]} ${W.edict}`);
      return entry.by === 'unrest'
        ? `Three governments failed in a row: ${passed} was passed from the top of the deck.`
        : `${name(entry.regentId as string)} and ${name(entry.stewardId as string)} passed ${passed}.`;
    }
    case 'veto_asked':
      return `${name(entry.stewardId)} asked for ${a(W.veto)}.`;
    case 'veto_refused':
      return `${name(entry.regentId)} refused the ${W.veto}.`;
    case 'vetoed':
      return `${name(entry.regentId)} and ${name(entry.stewardId)} agreed on ${a(W.veto)}: both ${W.edicts} were thrown away.`;
    case 'reshuffled':
      return 'The discards were shuffled into a new deck.';
    case 'inquiry':
      return `${name(entry.regentId)} ${NAMES.powers.inquiry.did} ${name(entry.targetId)}.`;
    case 'appointment':
      return `${name(entry.regentId)} ${NAMES.powers.appointment.did} ${name(entry.targetId)} as the next ${W.regent}.`;
    case 'foresight':
      return `${name(entry.regentId)} looked at the next 3 ${W.edicts}.`;
    case 'execution':
      return `${name(entry.regentId)} ${W.executed} ${name(entry.targetId)}.`;
    case 'game_over':
      return `${TEAM_NAME[entry.winner]} win. ${WIN_REASON_TEXT[entry.reason]}`;
  }
}

/** The moment the game is in, named and said in a line: the top of the game's screen */
export function describePhase(view: UsurperView): { name: string; description: string } {
  switch (view.phase) {
    case 'nomination':
      return { name: 'Nomination', description: `The ${W.regent} names ${a(W.steward)}` };
    case 'election':
      return { name: 'Election', description: 'Everyone votes on the pair' };
    case 'regent_discard':
    case 'steward_enact':
      return {
        name: cap(W.edicts),
        description: `The ${W.regent} and the ${W.steward} pass ${a(W.edict)}`,
      };
    case 'veto':
      return { name: cap(W.veto), description: `The ${W.regent} accepts or refuses` };
    case 'power':
      return view.power
        ? { name: POWER_TEXT[view.power].name, description: POWER_TEXT[view.power].short }
        : { name: 'Power', description: '' };
    case 'game_over':
      return {
        name: 'Game Over',
        description: view.winner ? `${TEAM_NAME[view.winner]} win` : 'The game was abandoned',
      };
  }
}

/** A name that fits the centre of the table */
function shortName(name: string): string {
  return name.length > 15 ? `${name.slice(0, 15)}...` : name;
}

/** The two lines at the centre of the table */
export function describeTable(
  view: UsurperView,
  name: (playerId: string) => string
): { line1: string; line2: string } {
  const round = `Round ${view.round}`;
  const regent = shortName(name(view.regent_id));
  const iAmRegent = view.me.id === view.regent_id;
  const iAmSteward = view.me.id === view.steward_id;

  switch (view.phase) {
    case 'nomination':
      return { line1: round, line2: iAmRegent ? `Name your ${W.steward}` : `${regent} is choosing` };
    case 'election':
      return { line1: round, line2: 'Vote on the pair' };
    case 'regent_discard':
      return { line1: round, line2: iAmRegent ? `Throw one ${W.edict} away` : `${regent} is choosing` };
    case 'steward_enact':
      return {
        line1: round,
        line2: iAmSteward
          ? `Pass one ${W.edict}`
          : `${view.steward_id ? shortName(name(view.steward_id)) : 'Someone'} is choosing`,
      };
    case 'veto':
      return { line1: round, line2: iAmRegent ? `Accept the ${W.veto}?` : `${regent} is deciding` };
    case 'power':
      return { line1: round, line2: view.power ? POWER_TEXT[view.power].name : 'Waiting' };
    case 'game_over':
      return { line1: 'Game Over', line2: view.winner ? `${TEAM_NAME[view.winner]} win` : 'Abandoned' };
  }
}
