/**
 * The assassin discussion (src/hooks/useDiscussionTimer.ts): the evil team's
 * 2-minute talk about who Merlin is, before the Assassin strikes.
 *
 * It opens by itself when the assassin phase begins: the manager's browser
 * starts it, once per game. AI players take part only while it runs, so a
 * discussion left to the manager's timer button kept them silent whenever
 * nobody pressed it. The manager can still end it early with that button, and
 * the Assassin can strike at any time.
 */

export interface AutoStartInput {
  /** Only the manager's browser runs the discussion timer. */
  isManager: boolean;
  inAssassinPhase: boolean;
  /** Connected to the voice room: the start is a message on its data channel. */
  connected: boolean;
  /** The Assassin is known: the discussion's focus tile is theirs. */
  assassinKnown: boolean;
  running: boolean;
  /** The discussion already ran in this game (a refresh, or the manager ended it). */
  startedBefore: boolean;
}

/** Whether the manager's browser should open the discussion now. */
export function shouldAutoStartDiscussion(s: AutoStartInput): boolean {
  return s.isManager && s.inAssassinPhase && s.connected && s.assassinKnown && !s.running && !s.startedBefore;
}
