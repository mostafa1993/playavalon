import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { Credit } from '@/components/usurper/Credit';
import { UsurperRules } from '@/components/usurper/UsurperRules';
import { NAMES, W, a, cap, label, readNames } from '@/lib/usurper/names';

/** A copy of the names file with one name changed (undefined takes it out) */
function namesWith(path: string, value: unknown): unknown {
  const copy = structuredClone(NAMES) as unknown as Record<string, unknown>;
  const keys = path.split('.');
  let at = copy;
  for (const key of keys.slice(0, -1)) {
    at = at[key] as Record<string, unknown>;
  }
  const last = keys[keys.length - 1];
  if (value === undefined) {
    delete at[last];
  } else {
    at[last] = value;
  }
  return copy;
}

describe('names.yml', () => {
  it('has every name the game uses', () => {
    expect(readNames(structuredClone(NAMES))).toEqual(NAMES);
  });

  it('builds the two kinds of edict from the kind and the word for an edict', () => {
    expect(W.loyalEdict).toBe(`${NAMES.edict.loyal} ${NAMES.edict.one}`);
    expect(W.traitorEdicts).toBe(`${NAMES.edict.traitor} ${NAMES.edict.many}`);
  });
});

describe('readNames', () => {
  it('names the name that is missing', () => {
    expect(() => readNames(namesWith('offices.regent', undefined))).toThrow('"offices.regent" is missing');
    expect(() => readNames(namesWith('powers.execution.did', undefined))).toThrow(
      '"powers.execution.did" is missing'
    );
  });

  it('refuses an empty name, and one that is not text', () => {
    expect(() => readNames(namesWith('unrest', '  '))).toThrow('"unrest" is missing');
    expect(() => readNames(namesWith('votes.aye', 1))).toThrow('"votes.aye" is missing');
  });

  it('refuses a whole group that is missing', () => {
    expect(() => readNames(namesWith('roles', undefined))).toThrow('"roles" should hold');
    expect(() => readNames(null)).toThrow('names.yml');
  });

  it('refuses a name the game does not use, so a typing mistake shows', () => {
    expect(() => readNames(namesWith('offices.regnet', 'Regent'))).toThrow(
      '"offices.regnet" is not a name the game uses'
    );
  });
});

describe('a', () => {
  it('goes by the first letter', () => {
    expect(a('Steward')).toBe('a Steward');
    expect(a('edict')).toBe('an edict');
    expect(a('Inquiry')).toBe('an Inquiry');
  });

  it('says "a" before a vowel letter that sounds like a consonant', () => {
    expect(a('Usurper')).toBe('a Usurper');
    expect(a('union')).toBe('a union');
  });
});

describe('label', () => {
  it('gives a name a capital', () => {
    expect(label('unrest')).toBe('Unrest');
  });

  it('leaves out the "the" a name is written with for its sentences', () => {
    expect(label('the tally')).toBe('Tally');
    expect(label('The tally')).toBe('Tally');
    expect(label('theatre')).toBe('Theatre');
  });
});

describe('cap', () => {
  it('gives the first letter a capital and leaves the rest', () => {
    expect(cap('unrest')).toBe('Unrest');
    expect(cap('a veto')).toBe('A veto');
    expect(cap('Regent')).toBe('Regent');
  });
});

describe('the credit to the original game', () => {
  const credit = renderToStaticMarkup(createElement(Credit));

  it('names the game, its makers and its license, and links to both', () => {
    expect(credit).toContain('Secret Hitler');
    expect(credit).toContain('Mike Boxleiter, Tommy Maranges and Mac Schubert');
    expect(credit).toContain('© Goat, Wolf, &amp; Cabbage');
    expect(credit).toContain('href="https://www.secrethitler.com"');
    expect(credit).toContain('href="https://creativecommons.org/licenses/by-nc-sa/4.0/"');
    expect(credit).toContain('Creative Commons BY-NC-SA 4.0');
  });

  it('says it is unofficial, and what is changed', () => {
    expect(credit).toContain('not affiliated with or endorsed by its makers');
    expect(credit).toContain('What is changed:');
  });

  it('closes the rules', () => {
    const text = (html: string) => html.replace(/<[^>]*>/g, '');
    expect(text(renderToStaticMarkup(createElement(UsurperRules))).endsWith(text(credit))).toBe(true);
  });
});
