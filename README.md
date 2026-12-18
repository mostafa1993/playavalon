# Avalon Online

A real-time multiplayer web application for playing social deduction games with
friends, face to face over video. It has two games:

- [Avalon](#avalon): knights on quests, with traitors among them.
- [Usurper](#usurper): a council that elects its leaders, with traitors among them.

Both are for 5-10 players, and both are unofficial fan-made versions of
published games: see [Credits](#credits).

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 18, TypeScript 5.x, Tailwind CSS 3.x
- **Backend**: Next.js API Routes, self-hosted Supabase (Postgres 17 + GoTrue Auth + Realtime)
- **Hosting**: Self-hosted — Docker + Traefik on a GCP VM
- **Testing**: Vitest (unit), Playwright (E2E)

> **Deploying / self-hosting:** the production stack (Next.js app + self-hosted Supabase) runs via Docker.
> See [`docs/deploy-from-scratch.md`](docs/deploy-from-scratch.md) and [`docs/self-host-supabase-plan.md`](docs/self-host-supabase-plan.md).
> The cloud-Supabase steps in "Getting Started" below are from the original setup and are now superseded.

## Getting Started

### Prerequisites

- Node.js 20.x or later
- npm 10.x or later
- Supabase account and project

### 1. Clone and Install

```bash
git clone <repository-url>
cd avalon-online
npm install
```

### 2. Supabase Setup

1. Create a new Supabase project at [supabase.com](https://supabase.com)

2. Run every migration in `supabase/migrations/`, in order (on the self-hosted stack,
   `deploy/migrate.sh` does this; see `docs/deploy-from-scratch.md`).

3. Copy your project credentials from Settings > API

The database API is server-only (migration 033): only the service role reads and writes
tables — the app's `/api` routes, the reviewer and the bot supervisor; the browser and the
bots' players use the anon key only to sign in and for broadcast channels. Realtime carries
only broadcast channels, so no table needs to be in the Realtime publication.

### 3. Environment Variables

Create a `.env.local` file in the project root:

```env
# Supabase (required) - Get from Supabase Dashboard > Settings > API
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Server-only (NEVER expose to client or commit to git)
SUPABASE_SERVICE_ROLE_KEY=
```

**Where to find these:**
1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project → **Settings** → **API**
3. Copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role secret** key → `SUPABASE_SERVICE_ROLE_KEY`

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run test` | Run unit tests |
| `npm run test:e2e` | Run E2E tests |

## Project Structure

```
src/
├── app/                    # Next.js App Router pages
│   ├── api/               # API routes (games/ for Avalon, usurper/ for Usurper)
│   ├── rooms/             # Rooms and their lobby, for both games
│   ├── game/              # An Avalon game
│   ├── usurper/           # A Usurper game
│   └── rules/             # The rules of both games
├── components/
│   ├── game/              # Avalon's screens
│   ├── usurper/           # Usurper's screens
│   ├── table/             # The round table both games are played at
│   ├── lobby/             # The lobby's setup cards
│   └── ui/                # Reusable UI components
├── hooks/                 # Custom React hooks
├── lib/
│   ├── supabase/         # Database clients and queries
│   ├── domain/           # Avalon's rules (pure functions)
│   ├── usurper/          # Usurper's rules, texts and names
│   └── utils/            # Utility functions
└── types/                 # TypeScript types

tests/
├── unit/                  # Unit tests (Vitest)
└── e2e/                  # End-to-end tests (Playwright)

agents/                    # AI players and the AI reviewer (see agents/README.md)

supabase/
└── migrations/           # Database migrations

deploy/                    # Scripts that run the production stack
```

## The games

A room is for one game, chosen when the room is created. Everything around the
game is the same for both:

1. A player creates a room for 5-10 players and shares its code.
2. The others join with the code. AI players (bots) can fill the empty seats.
3. The room's manager can change the setup in the lobby's "Edit setup" card, and
   starts the game when the room is full.
4. The players talk over the room's video call while they play.
5. When the game ends, any player presses "Play again": one new room opens with
   the same settings, every player still on the game-over screen is moved into
   its lobby, and anyone who comes back later gets a "Join next game" button.

Both games are played at the same round table (`src/components/table/RoundTable.tsx`):
the players in a circle, the crown on whoever leads the round, and every vote
shown on the seats for a moment once all are in.

The two sections below have the same parts: about the game, its rules, its
setup, its AI players, what else comes with it, and where it is in the code.

### Avalon

**About.** A game of hidden roles for 5-10 players. Good (the Loyal Servants of
Arthur) tries to complete quests; Evil (the Minions of Mordred) tries to make
them fail without being found out. Based on *The Resistance: Avalon*, designed
by Don Eskridge and published by Indie Boards & Cards.

**Rules.** On the Rules page (`/rules`, the Avalon tab) and in the game's own
rulebook window: the roles, the game modes, the flow of a game and a visual
guide. In short:

- Each round a leader proposes a team, everyone votes on it, and the team goes
  on a quest, where each member secretly plays Success or Fail.
- Good wins with three successful quests, unless Merlin is in the game: then
  the Assassin gets one guess at who Merlin is, and wins it for Evil if right.
  The decision is the Assassin's alone; before it, the Assassin may ask the
  evil team once: a 30-second poll, or 50 seconds to talk with one teammate.
- Evil wins with three failed quests, or when five teams in a row are rejected.

| Players | Good | Evil |
|---------|------|------|
| 5 | 3 | 2 |
| 6 | 4 | 2 |
| 7 | 4 | 3 |
| 8 | 5 | 3 |
| 9 | 6 | 3 |
| 10 | 6 | 4 |

**Setup.** The manager chooses, when creating the room or later in the lobby:

- the number of players;
- the special roles: Merlin (who brings the Assassin), Percival, Morgana,
  Mordred, Oberon (standard or chaos), and from 7 players the Lunatic and the
  Brute;
- the Lady of the Lake;
- what Merlin and Evil are shown: Merlin's decoy, split intel, Oberon split
  intel, and the evil ring;
- an intro round of talk before the first proposal;
- the number of AI players.

When the room is full the manager deals the roles, each player confirms theirs,
and the game starts.

**AI players.** Bots fill the empty seats (`agents/bot-supervisor/`). Each bot
plays by rules, or, in `smart` mode, with a language model, listening to the
call and speaking on its turns.

**Also.** AI Game Review (a reviewer joins the call, records the discussion and
writes a report on the game: `agents/reviewer/`), watching a game without
playing (`/watch/[gameId]`), and Game Stats with a hall of fame and questions to
the reviewer (`/stats`).

**In the code.**

- The rules are pure functions in `src/lib/domain/` (`game-state-machine.ts`,
  `team-selection.ts`, `vote-calculator.ts`, `quest-resolver.ts`,
  `win-conditions.ts`, `visibility.ts`, ...).
- The game is stored in its own tables (`games`, proposals, votes, quest
  actions, ...), read and written through `src/lib/supabase/`.
- Page: `src/app/game/[gameId]`. Screens: `src/components/game/`.
- API: `/api/games/[gameId]` (the caller's view) and one route per move below
  it (`propose`, `vote`, `quest`, `assassin-guess`, `lady-investigate`, ...).

### Usurper

**About.** A game of hidden roles for 5-10 players. Each round the table elects
two of its players to office, and the two of them pass one law out of three that
only they have seen. Most players are on one side; a hidden few are on the
other, and one of the few wins the game by being elected late on. Based on
[Secret Hitler](https://www.secrethitler.com) by Mike Boxleiter, Tommy Maranges
and Mac Schubert.

"Usurper" is the game's name in the code (`usurper` in folders, addresses and
tables). The names players see, for the game and for every role, office, law
and power, come from one file: see "Names" below.

**Rules.** On the Rules page (`/rules`, the second tab) and in the game's own
rules window (`src/components/usurper/UsurperRules.tsx`). They are the rules of
the original game. In short, in the code's words:

- Each round the Regent, who changes every round, names a Steward, and
  everyone votes on the pair. Elected, the Regent draws three edicts, throws
  one away and hands two to the Steward, who passes one.
- Some Traitor edicts give the Regent a power: look into a player, name the
  next Regent, see the next three edicts, or execute a player.
- Loyalists win with five Loyal edicts, or by executing the Usurper.
- Traitors win with six Traitor edicts, or when the Usurper is elected Steward
  after the third Traitor edict.

| Players | Loyalists | Traitors | Usurper |
|---------|-----------|----------|---------|
| 5 | 3 | 1 | 1 |
| 6 | 4 | 1 | 1 |
| 7 | 4 | 2 | 1 |
| 8 | 5 | 2 | 1 |
| 9 | 5 | 3 | 1 |
| 10 | 6 | 3 | 1 |

**Setup.** The manager chooses the number of players and the number of AI
players, and nothing else: the roles follow from the number of players. When
the room is full the manager starts the game and the roles are dealt.

**AI players.** Bots fill the empty seats as in Avalon. In this game they play
by rules only, without a voice or a language model, whatever their config's
`mode` (`agents/bot-supervisor/src/usurper/`).

**Also.** Not in this game yet: AI Game Review, watching and Game Stats.

**Names.** The game's names (the game, the roles, the offices, the edicts, the
powers) are written once, in `src/lib/usurper/names.yml`. Every screen, message
and rule text is built from that file, so a name is changed there and nowhere
else; `tests/unit/usurper/renamed.test.ts` fails when a screen writes one out
by hand. Not from the file: the code's own names, the addresses
(`/usurper/...`), the database and this README.

The credit to the original game is shown under the rules and under the game's
board. It is written once, in `src/components/usurper/Credit.tsx`, and is not
built from `names.yml`: whatever the names are changed to, the credit stays.

**In the code.**

- The rules are pure functions in `src/lib/usurper/` (`engine.ts`), each
  player's view of the game in `view.ts`, and the sentences shown on screen in
  `text.ts`.
- The whole game is one JSON value on its `usurper_games` row (migration 034),
  read and written only by the server.
- Page: `src/app/usurper/[gameId]`. Screens: `src/components/usurper/`.
- API: `GET /api/usurper/[gameId]` (the caller's view),
  `POST /api/usurper/[gameId]/action` (a move), and
  `POST /api/usurper/[gameId]/play-again`.
- To try it alone on localhost: create a room for this game, run
  `npx tsx scripts/usurper-fake-players.ts <ROOM_CODE>` to fill the other seats
  with stand-ins that play their own moves, then press Start Game. Or run the
  bot supervisor (`npm run bots`) and give the room bots.

## Development

### Running Tests

```bash
# Unit tests
npm run test

# Unit tests with UI
npm run test:ui

# E2E tests (requires dev server running)
npm run test:e2e
```

### Code Style

This project uses:
- ESLint with strict TypeScript rules
- Prettier for formatting
- Tailwind CSS for styling

## Credits

Both games here are unofficial fan-made versions, not affiliated with or
endorsed by their makers.

- **Avalon** is based on *The Resistance: Avalon*, designed by Don Eskridge and
  published by Indie Boards & Cards, who own the game and its name.
- **Usurper** is based on [Secret Hitler](https://www.secrethitler.com) by Mike
  Boxleiter, Tommy Maranges and Mac Schubert (© Goat, Wolf, & Cabbage), used
  under the
  [Creative Commons BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
  license. What is changed: it is played online, the screens and the wording of
  the rules are new, and the names used here may differ from the original. That
  license asks for this credit, for no commercial use, and for the same license
  on anything built from the game (see [LICENSE](LICENSE)).

## License

The work by mostafa1993 is under the MIT License. The original code by Ehsan
Sabaghian (from github.com/ehsanbiostat/avalon_2) stays all rights reserved
unless Ehsan agrees otherwise. Usurper's rules and wording are under
CC BY-NC-SA 4.0, the license of the game it is based on. See [LICENSE](LICENSE)
for the details and for third-party files.
