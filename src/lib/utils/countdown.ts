/**
 * A countdown the server keeps, shown by a browser.
 *
 * The server says how much was left when it answered (remaining_ms); the
 * browser adds that to its own clock when the answer arrives, and counts down
 * from there, so the two clocks need not agree. Every answer arrives a little
 * after it was written, which puts the deadline a little late: of the answers
 * about one countdown, the earliest deadline is the nearest to the truth, and
 * the display never jumps back up.
 */

export interface Deadline {
  /** Which countdown this is; another key starts afresh. */
  key: string;
  /** When it ends, on this browser's clock (ms since the epoch). */
  at: number;
}

export function anchorDeadline(previous: Deadline | null, key: string, remainingMs: number, now: number): Deadline {
  const at = now + Math.max(0, remainingMs);
  return { key, at: previous && previous.key === key ? Math.min(previous.at, at) : at };
}

export function msLeft(deadline: Deadline, now: number): number {
  return Math.max(0, deadline.at - now);
}
