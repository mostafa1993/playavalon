# Avalon Online

A real-time multiplayer web application for playing the social deduction game "Avalon" online.

## Tech Stack

- **Frontend**: Next.js 14+ (App Router), React 18+, TypeScript 5.x, Tailwind CSS 3.x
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
│   ├── api/               # API routes
│   ├── rooms/             # Room pages
│   └── game/              # Game pages
├── components/
│   └── ui/                # Reusable UI components
├── hooks/                 # Custom React hooks
├── lib/
│   ├── supabase/         # Database clients and queries
│   ├── domain/           # Business logic (pure functions)
│   └── utils/            # Utility functions
├── types/                 # TypeScript types
└── styles/               # Global styles

tests/
├── unit/                  # Unit tests (Vitest)
├── integration/          # Integration tests
└── e2e/                  # End-to-end tests (Playwright)

specs/                     # Feature specifications
└── 001-avalon-mvp-lobby/ # MVP Lobby specification

supabase/
└── migrations/           # Database migrations
```

## Game Rules (MVP)

### Roles
- **Good (Loyal Servants of Arthur)**: Work to complete quests
- **Evil (Minions of Mordred)**: Sabotage the quests

### Role Distribution
| Players | Good | Evil |
|---------|------|------|
| 5 | 3 | 2 |
| 6 | 4 | 2 |
| 7 | 4 | 3 |
| 8 | 5 | 3 |
| 9 | 6 | 3 |
| 10 | 6 | 4 |

### MVP Flow
1. Create a room (5-10 players)
2. Share room code with friends
3. Players join using the room code
4. Room manager distributes roles when full
5. Each player confirms their role
6. Game starts (placeholder for full game)
7. When the game ends, any player presses "Play again": one new room opens with the same settings, every player still on the game-over screen is moved into its lobby, and anyone who comes back later gets a "Join next game" button

## The second game: Usurper

A room is for one of two games, chosen when it is created: Avalon, or Usurper.
Usurper is a council game of elections and secret edicts for 5-10 players; its
rules are on the Rules page (`/rules`, the Usurper tab) and in
`src/components/usurper/UsurperRules.tsx`.

It is based on [Secret Hitler](https://www.secrethitler.com) by Mike Boxleiter,
Tommy Maranges and Mac Schubert (© Goat, Wolf, & Cabbage), used under the
[Creative Commons BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
license. It is an unofficial fan-made version, not affiliated with or endorsed
by its makers. What is changed: it is played online, the screens and the wording
of the rules are new, and the names used here may differ from the original.
That license asks for this credit, for no commercial use, and for the same
license on anything built from the game (see [LICENSE](LICENSE)).

- Rooms, accounts, seats, video and bots are shared with Avalon, and the lobby's
  "Edit setup" card (players and bots) is the same in both games. A Usurper room
  has no role setup, AI review, watching or stats: the manager starts the full
  room and the roles are dealt.
- Bots fill a Usurper room's empty seats as they do an Avalon room's (the Bots
  number in the lobby and the create dialog; the bot supervisor seats them).
  They play Usurper by rules, without a voice or a model, whatever their config's
  `mode`: `agents/bot-supervisor/src/usurper/`.
- The rules are pure functions in `src/lib/usurper/` (`engine.ts`), each
  player's view of the game in `view.ts`, and the sentences shown on screen in
  `text.ts`. The whole game is one JSON value on its `usurper_games` row
  (migration 034), read and written only by the server.
- The game's names (the game, the roles, the offices, the edicts, the powers)
  are written once, in `src/lib/usurper/names.yml`. Every screen, message and
  rule text is built from that file, so a name is changed there and nowhere
  else; `tests/unit/usurper/renamed.test.ts` fails when a screen writes one out
  by hand. Not from the file: the code's own names, the addresses
  (`/usurper/...`), the database and this README.
- The credit above is shown under the rules and under the game's board. It is
  written once, in `src/components/usurper/Credit.tsx`, and is not built from
  `names.yml`: whatever the names are changed to, the credit stays.
- API: `GET /api/usurper/[gameId]` (the caller's view),
  `POST /api/usurper/[gameId]/action` (a move), and
  `POST /api/usurper/[gameId]/play-again`.
- To try it alone on localhost: create a Usurper room, run
  `npx tsx scripts/usurper-fake-players.ts <ROOM_CODE>` to fill the other seats
  with stand-ins that play their own moves, then press Start Game. Or run the
  bot supervisor (`cd agents/bot-supervisor && AGENTS_ENV_FILE=../../.env.local
  npx tsx src/supervisor/index.ts`) and give the room bots.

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
- **The second game** is based on [Secret Hitler](https://www.secrethitler.com)
  by Mike Boxleiter, Tommy Maranges and Mac Schubert (© Goat, Wolf, & Cabbage),
  used under the
  [Creative Commons BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
  license. What is changed is said in "The second game" above.

## License

The work by mostafa1993 is under the MIT License. The original code by Ehsan
Sabaghian (from github.com/ehsanbiostat/avalon_2) stays all rights reserved
unless Ehsan agrees otherwise. The second game's rules and wording are under
CC BY-NC-SA 4.0, the license of the game it is based on. See [LICENSE](LICENSE)
for the details and for third-party files.
