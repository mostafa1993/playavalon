/**
 * When a bot Assassin strikes: after its consultation with the evil team.
 *
 * The rule brain offers the strike only once the consultation is closed (the
 * poll's answers are in or its 30 seconds are up; the talk's 50 seconds are
 * up). After a poll the answers are there to read: strike at once. After a
 * talk the teammate's last words are still being transcribed and relayed:
 * wait AFTER_TALK_MS from the moment the bot first saw the talk closed.
 */

export const AFTER_TALK_MS = 8_000;

export function strikeReady(input: {
  now: number;
  /** A talk in which a teammate was picked; a poll, an empty talk or no consultation needs no wait. */
  talked: boolean;
  /** When the bot first saw the consultation closed. */
  closedSeenAt: number | null;
}): boolean {
  if (!input.talked) return true;
  return input.closedSeenAt !== null && input.now - input.closedSeenAt >= AFTER_TALK_MS;
}
