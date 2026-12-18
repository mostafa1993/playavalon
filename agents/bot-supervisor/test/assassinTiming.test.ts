import test from 'node:test';
import assert from 'node:assert/strict';
import { AFTER_TALK_MS, strikeReady } from '../src/brains/assassinTiming.ts';

test('after a poll, or with nobody talked to, the Assassin strikes at once', () => {
  assert.equal(strikeReady({ now: 1_000, talked: false, closedSeenAt: null }), true);
  assert.equal(strikeReady({ now: 1_000, talked: false, closedSeenAt: 1_000 }), true);
});

test('after a talk, it waits a little for the last words to be transcribed', () => {
  const closed = 50_000;
  assert.equal(strikeReady({ now: closed, talked: true, closedSeenAt: null }), false);
  assert.equal(strikeReady({ now: closed + AFTER_TALK_MS - 1, talked: true, closedSeenAt: closed }), false);
  assert.equal(strikeReady({ now: closed + AFTER_TALK_MS, talked: true, closedSeenAt: closed }), true);
});
