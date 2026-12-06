/**
 * Usurper: the game's names, read from names.yml.
 *
 * names.yml is the one place a name is written. This module checks that the
 * file has every name, and hands them out as W, the words the screens and
 * texts build their sentences from.
 */

import file from './names.yml';

/** Every name names.yml must have. The texts here only show the file's shape. */
const SHAPE = {
  game: { name: '', tagline: '', story: '' },
  table: '',
  roles: {
    loyalist: { one: '', many: '' },
    traitor: { one: '', many: '' },
    usurper: '',
  },
  offices: { regent: '', steward: '' },
  edict: { one: '', many: '', loyal: '', traitor: '' },
  unrest: '',
  votes: { aye: '', nay: '' },
  veto: '',
  powers: {
    inquiry: { name: '', act: '', did: '' },
    appointment: { name: '', act: '', did: '' },
    foresight: { name: '' },
    execution: { name: '', act: '', did: '' },
  },
};

export type Names = typeof SHAPE;

type Shape = { [key: string]: Shape | string };

/** Throws on the first name that is missing, empty or not known. */
function check(shape: Shape, value: unknown, path: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`names.yml: "${path}" should hold ${Object.keys(shape).join(', ')}`);
  }
  const given = value as Record<string, unknown>;
  for (const key of Object.keys(given)) {
    if (!(key in shape)) {
      throw new Error(`names.yml: "${path ? `${path}.` : ''}${key}" is not a name the game uses`);
    }
  }
  for (const [key, expected] of Object.entries(shape)) {
    const at = path ? `${path}.${key}` : key;
    if (typeof expected !== 'string') {
      check(expected, given[key], at);
    } else if (typeof given[key] !== 'string' || !(given[key] as string).trim()) {
      throw new Error(`names.yml: "${at}" is missing`);
    }
  }
}

/** The content of a names file, checked. */
export function readNames(content: unknown): Names {
  check(SHAPE, content, '');
  return content as Names;
}

export const NAMES = readNames(file);

/** With a capital first letter, for the start of a sentence. */
export function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * As a label or a heading. A name that needs "the" in a sentence is written
 * with it in names.yml ("the tally grows by one"); a label leaves it out.
 */
export function label(text: string): string {
  return cap(text.replace(/^the\s+/i, ''));
}

/**
 * With "a" or "an" in front. Goes by the first letter, apart from the common
 * spellings where a vowel letter sounds like a consonant ("a union").
 */
export function a(text: string): string {
  const an = /^[aeiou]/i.test(text) && !/^(uni|use|usu|eu|one)/i.test(text);
  return `${an ? 'an' : 'a'} ${text}`;
}

const { roles, offices, edict, votes, powers } = NAMES;

/** The game's words, as they read in the middle of a sentence. */
export const W = {
  table: NAMES.table,
  loyalist: roles.loyalist.one,
  loyalists: roles.loyalist.many,
  traitor: roles.traitor.one,
  traitors: roles.traitor.many,
  usurper: roles.usurper,
  regent: offices.regent,
  steward: offices.steward,
  edict: edict.one,
  edicts: edict.many,
  loyalEdict: `${edict.loyal} ${edict.one}`,
  loyalEdicts: `${edict.loyal} ${edict.many}`,
  traitorEdict: `${edict.traitor} ${edict.one}`,
  traitorEdicts: `${edict.traitor} ${edict.many}`,
  unrest: NAMES.unrest,
  aye: votes.aye,
  nay: votes.nay,
  veto: NAMES.veto,
  inquiry: powers.inquiry.name,
  appointment: powers.appointment.name,
  foresight: powers.foresight.name,
  execution: powers.execution.name,
  execute: powers.execution.act,
  executed: powers.execution.did,
} as const;
