import { describe, it, expect } from 'vitest';
import {
  dealRoles,
  newDeck,
  powerForTraitorEdict,
  roleCounts,
  traitorTrack,
  usurperKnowsTraitors,
} from '@/lib/usurper/setup';
import { players, seededRandom } from './helpers';

describe('roleCounts', () => {
  it('gives each table size its Loyalists, Traitors and one Usurper', () => {
    expect(roleCounts(5)).toEqual({ loyalists: 3, traitors: 1, usurper: 1 });
    expect(roleCounts(6)).toEqual({ loyalists: 4, traitors: 1, usurper: 1 });
    expect(roleCounts(7)).toEqual({ loyalists: 4, traitors: 2, usurper: 1 });
    expect(roleCounts(8)).toEqual({ loyalists: 5, traitors: 2, usurper: 1 });
    expect(roleCounts(9)).toEqual({ loyalists: 5, traitors: 3, usurper: 1 });
    expect(roleCounts(10)).toEqual({ loyalists: 6, traitors: 3, usurper: 1 });
  });

  it('refuses a table of fewer than 5 or more than 10', () => {
    expect(() => roleCounts(4)).toThrow();
    expect(() => roleCounts(11)).toThrow();
  });
});

describe('dealRoles', () => {
  it('deals every player one role, in the counts for the table size', () => {
    for (let count = 5; count <= 10; count++) {
      const roles = Object.values(dealRoles(players(count), seededRandom(count)));
      const expected = roleCounts(count);
      expect(roles).toHaveLength(count);
      expect(roles.filter((r) => r === 'usurper')).toHaveLength(1);
      expect(roles.filter((r) => r === 'traitor')).toHaveLength(expected.traitors);
      expect(roles.filter((r) => r === 'loyalist')).toHaveLength(expected.loyalists);
    }
  });
});

describe('newDeck', () => {
  it('holds 6 Loyal and 11 Traitor edicts', () => {
    const deck = newDeck(seededRandom());
    expect(deck).toHaveLength(17);
    expect(deck.filter((e) => e === 'loyal')).toHaveLength(6);
    expect(deck.filter((e) => e === 'traitor')).toHaveLength(11);
  });
});

describe('traitorTrack', () => {
  it('has the powers of the small table at 5 and 6 players', () => {
    const track = [null, null, 'foresight', 'execution', 'execution', null];
    expect(traitorTrack(5)).toEqual(track);
    expect(traitorTrack(6)).toEqual(track);
  });

  it('has the powers of the middle table at 7 and 8 players', () => {
    const track = [null, 'inquiry', 'appointment', 'execution', 'execution', null];
    expect(traitorTrack(7)).toEqual(track);
    expect(traitorTrack(8)).toEqual(track);
  });

  it('has the powers of the large table at 9 and 10 players', () => {
    const track = ['inquiry', 'inquiry', 'appointment', 'execution', 'execution', null];
    expect(traitorTrack(9)).toEqual(track);
    expect(traitorTrack(10)).toEqual(track);
  });

  it('gives the power of the nth Traitor edict', () => {
    expect(powerForTraitorEdict(5, 1)).toBeNull();
    expect(powerForTraitorEdict(5, 3)).toBe('foresight');
    expect(powerForTraitorEdict(8, 2)).toBe('inquiry');
    expect(powerForTraitorEdict(10, 1)).toBe('inquiry');
    expect(powerForTraitorEdict(10, 6)).toBeNull();
  });
});

describe('usurperKnowsTraitors', () => {
  it('is true only at 5 and 6 players', () => {
    expect(usurperKnowsTraitors(5)).toBe(true);
    expect(usurperKnowsTraitors(6)).toBe(true);
    expect(usurperKnowsTraitors(7)).toBe(false);
    expect(usurperKnowsTraitors(10)).toBe(false);
  });
});
