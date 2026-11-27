/**
 * The stats dashboard's data (/stats): every finished game, as the API sends
 * it, and what the page computes from it (aggregate.ts).
 */

export type Team = 'good' | 'evil';

/** How a game ended: good's win, or the way evil won. */
export type Outcome = 'good' | 'evil_quests' | 'evil_merlin' | 'evil_rejections';

export const OUTCOMES: readonly Outcome[] = ['good', 'evil_quests', 'evil_merlin', 'evil_rejections'];

/** One player in one game. */
export interface StatsPlayerGame {
  id: string;
  team: Team;
  /** The special role (merlin, servant, assassin, ...). */
  role: string;
  won: boolean;
  isBot: boolean;
  /** Approved teams (quests) they were on. */
  questTeams: number;
  /** Their votes as a good player other than Merlin, and the right ones: a team with evil on it rejected, a clean one approved. */
  readVotes: number;
  readRight: number;
  /** Quest cards they played, and the fails among them. */
  questCards: number;
  fails: number;
  /** Their guesses in the end-of-game Merlin quiz (not as Merlin), and the right ones. */
  quizGuesses: number;
  quizRight: number;
}

export interface StatsGame {
  id: string;
  endedAt: string;
  playerCount: number;
  /** The roles in play, e.g. "Merlin & Assassin + Mordred". */
  setup: string;
  /** Options switched on: Lady of the Lake, Merlin decoy, split intel, evil ring. */
  options: string[];
  outcome: Outcome;
  /** The game reached the assassination (the assassin named someone). */
  assassination: boolean;
  /** Approved teams (quests) in the game. */
  quests: number;
  players: StatsPlayerGame[];
}

export interface StatsPayload {
  games: StatsGame[];
  /** Player id → display name. */
  names: Record<string, string>;
  generatedAt: string;
}
