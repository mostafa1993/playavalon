import { describe, expect, it } from 'vitest';
import { anchorDeadline, msLeft } from '@/lib/utils/countdown';

describe("a countdown the server keeps, on a browser's clock", () => {
  it("starts from what the server said was left, added to the browser's own time", () => {
    const deadline = anchorDeadline(null, 'poll', 30_000, 1_000);
    expect(deadline).toEqual({ key: 'poll', at: 31_000 });
    expect(msLeft(deadline, 1_000)).toBe(30_000);
    expect(msLeft(deadline, 21_000)).toBe(10_000);
    expect(msLeft(deadline, 99_000)).toBe(0);
  });

  it('a later answer about the same countdown never pushes the end back', () => {
    const first = anchorDeadline(null, 'talk', 50_000, 1_000); // ends at 51 000
    // read again 3 s later; the answer was 400 ms on its way, so it says 47 000 at 4 400
    const second = anchorDeadline(first, 'talk', 47_000, 4_400);
    expect(second.at).toBe(51_000);
    // an answer that came fast pulls it in
    const third = anchorDeadline(second, 'talk', 43_900, 7_000);
    expect(third.at).toBe(50_900);
  });

  it('another countdown starts afresh', () => {
    const poll = anchorDeadline(null, 'poll', 5_000, 1_000);
    expect(anchorDeadline(poll, 'talk', 50_000, 2_000)).toEqual({ key: 'talk', at: 52_000 });
  });

  it('nothing left is over at once', () => {
    expect(msLeft(anchorDeadline(null, 'poll', 0, 5_000), 5_000)).toBe(0);
    expect(anchorDeadline(null, 'poll', -200, 5_000).at).toBe(5_000);
  });
});
