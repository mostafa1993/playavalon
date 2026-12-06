/**
 * The app's releases, newest first: the version on the home page and the
 * notes on /releases. Each has a git tag `v<version>` on its commit.
 *
 * A new release: add it at the top, set the same version in package.json
 * (the test checks they agree), and tag the commit.
 */

import { GAME_NAME } from '@/lib/usurper/text';

export interface Release {
  version: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  highlights: string[];
}

export const RELEASES: Release[] = [
  {
    version: '1.2.1',
    date: '2026-12-06',
    title: 'The new game at the round table',
    highlights: [
      `${GAME_NAME} now looks like Avalon: the players sit at the same round table, and voting works the same way, with every vote shown at the table once all are in.`,
      "Its board is drawn as two rows of circles, like Avalon's quests.",
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-06',
    title: 'A second game',
    highlights: [
      `A second game to play: ${GAME_NAME}, a game of elections and hidden roles for 5 to 10 players. Choose the game when you create a room.`,
      "Its rules are on the Rules page, next to Avalon's, and behind the Rules button during the game.",
      'AI players can fill its empty seats too. In this game they play without a voice.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-04',
    title: 'Your account, and AI players on demand',
    highlights: [
      'An Account page, next to Log out: change your display name, username, email and password.',
      'Forgot your password? The reset email now really arrives.',
      'In the lobby, Edit setup changes how many AI players join: more come in, or the last to arrive leave.',
    ],
  },
  {
    version: '1.0.3',
    date: '2026-11-29',
    title: 'A new home page',
    highlights: [
      'The home page shows good and evil facing each other across the lake below the castle: a full background on computers, sharp up to 4K and ultrawide screens, and its own square picture on phones.',
      "Game Stats: a player's two accounts count as one, the Hall of fame is for players with 10 or more games, and equal scores rank by games played or share a place.",
      'Calls of more than 6 players receive cameras at 360p, so they run smoother.',
      'The quest that decides the game shows its success and fail cards before the game ends.',
    ],
  },
  {
    version: '1.0.2',
    date: '2026-11-27',
    title: 'Support the game',
    highlights: ['A Support page, linked from the home page: donate with PayPal, or scan the QR code on your phone.'],
  },
  {
    version: '1.0.1',
    date: '2026-11-27',
    title: 'Stats, and versions',
    highlights: [
      'Game Stats: how games end, overall and by setup, table size and options, for all time, the last 30 days, one game night or one setup.',
      'Hall of fame: best Merlin, sharpest Assassin, evil detector, most trusted, master of disguise, saboteur, Merlin hunter and top winner.',
      "Every player's record on each side, the roles they have had, win rate by role, and AI players against people.",
      'Ask the reviewer: ask the AI about all your games, in Persian or English.',
      'Version numbers, and this page of what each release brought.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-21',
    title: 'AI players in the lobby',
    highlights: [
      'Call Parisa, Koorosh, Dariush or Mandana by name in the lobby: they answer, then go quiet again.',
      'A room asking for one AI player gets any of the four, at random.',
      'Games with cameras on no longer overload the server.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-11-15',
    title: 'AI players that listen',
    highlights: [
      'AI players hear the table live and catch up on what was just said before they speak.',
      'They talk back in the discussion before the assassin picks.',
      'One-minute turns for AI players, and quicker team proposals.',
      'The smart AI players are Parisa, Koorosh, Dariush and Mandana.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-11-15',
    title: 'Smart AI players',
    highlights: [
      'AI players that follow the whole game, keep their own read of the table, vote after the talk and speak briefly on their turn.',
      'They take part in the assassin phase and tell what the Lady of the Lake showed them.',
      'The AI reviewer moves to Gemini 4.',
      'The home page says why creating or joining a room was refused.',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-11-14',
    title: 'A reviewer to trust, and to ask',
    highlights: [
      'The AI report is built from a full record of the game, every statement checked against it; written in Persian, translated to English.',
      'Each player can chat with the AI reviewer about their game.',
      "Play again: everyone moves into the next game's lobby from a finished game.",
      'Setups without Merlin.',
      'The Role button shows your whole role card.',
      'Players no longer receive hidden roles they should not see.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-06-28',
    title: 'Smoother lobby and intro',
    highlights: [
      'The room setup can be changed before roles are dealt.',
      'The intro round ends on its own once everyone has spoken.',
      'The blind reviewer knows the room\'s public setup.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-06-13',
    title: 'The first talking AI player',
    highlights: ['A first AI player with an AI brain: it hears the table and speaks Persian on its turn.'],
  },
  {
    version: '0.4.0',
    date: '2026-06-10',
    title: 'Our own servers, and two kinds of review',
    highlights: [
      'The app runs on its own servers, database and sign-in included.',
      'AI reviews in two modes: blind (a detective guesses the roles from public play) or god (knows every role and grades each player).',
      'The intro round runs on the speaking timer, and the reviewer records it.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-06-08',
    title: 'The AI reviewer, and bots',
    highlights: [
      'The AI game reviewer listens to the game and writes a report in Persian and English.',
      'Emoji reactions, and a choice of video layouts.',
      'A timed discussion before the assassin picks.',
      'Merlin quiz results voter by voter; Merlin no longer votes in it.',
      'A one-time intro round at the start of a game.',
      'Bots can fill empty seats.',
      'Managers can mute a player, and confirm a player stuck in the lobby.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-04-17',
    title: 'Player accounts',
    highlights: ['Sign up and log in: your player is your account, on any device.', "A countdown clock on the speaker's video."],
  },
  {
    version: '0.1.0',
    date: '2026-04-14',
    title: 'Avalon online',
    highlights: [
      'The whole game: rooms, lobby, roles, team building, votes, quests, the assassin and the reveal.',
      'Merlin, Percival, Morgana, Mordred, Oberon, Lunatic and Brute, and the Lady of the Lake.',
      'Variants: Merlin decoy, Merlin and Oberon split intel, evil ring.',
      'The end-of-game Merlin quiz.',
      'Video calls and chat at the table, with a speaking timer.',
      'Watch a game as a spectator, and the rulebook in the app.',
      'Rejoin after a lost connection; rooms tidy up after a game.',
    ],
  },
];

export const APP_VERSION = RELEASES[0]!.version;
