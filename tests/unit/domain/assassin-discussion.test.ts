import { describe, expect, it } from 'vitest';
import { shouldAutoStartDiscussion, type AutoStartInput } from '@/lib/domain/assassin-discussion';

const ready: AutoStartInput = {
  isManager: true,
  inAssassinPhase: true,
  connected: true,
  assassinKnown: true,
  running: false,
  startedBefore: false,
};

describe('the assassin discussion opens by itself', () => {
  it("in the manager's browser, as the assassin phase begins", () => {
    expect(shouldAutoStartDiscussion(ready)).toBe(true);
  });

  it('in no one else’s, and outside the assassin phase never', () => {
    expect(shouldAutoStartDiscussion({ ...ready, isManager: false })).toBe(false);
    expect(shouldAutoStartDiscussion({ ...ready, inAssassinPhase: false })).toBe(false);
  });

  it('waits for the voice room and the Assassin to be known', () => {
    expect(shouldAutoStartDiscussion({ ...ready, connected: false })).toBe(false);
    expect(shouldAutoStartDiscussion({ ...ready, assassinKnown: false })).toBe(false);
  });

  it('once per game: not while it runs, nor again after a refresh or an early end', () => {
    expect(shouldAutoStartDiscussion({ ...ready, running: true })).toBe(false);
    expect(shouldAutoStartDiscussion({ ...ready, startedBefore: true })).toBe(false);
  });
});
