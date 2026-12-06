/**
 * Dev script: fill a Usurper room's empty seats with stand-in players, and play
 * their moves until the game ends. For trying the game alone on localhost.
 *
 * Usage:
 *   npx tsx scripts/usurper-fake-players.ts <ROOM_CODE> [--base http://localhost:3000] [--delay 1500]
 *
 * Create a Usurper room in the browser, run this with its code, then press
 * Start Game once the seats are full. The stand-ins use the same dev accounts
 * as scripts/add-fake-players.ts (bot_alice … bot_iris) and go through the
 * app's HTTP API like a browser does, so they only ever see their own view.
 *
 * They play as the bots do (agents/bot-supervisor/src/usurper/brain.ts). The
 * difference is how they get there: this script seats them by hand in one
 * process, where a room's Bots setting needs the bot supervisor running.
 */

import { readFileSync } from 'fs';
import { ensureBot, serviceClientFromEnv } from '../agents/bot-supervisor/src/util/credentials.js';
import { decideMove, newMemory, remember, type BotMemory } from '../agents/bot-supervisor/src/usurper/brain.js';
import type { UsurperGameResponse } from '../src/lib/usurper/types';

const BOT_NAMES = ['alice', 'bob', 'charlie', 'diana', 'erin', 'frank', 'grace', 'henry', 'iris'];

// Load .env.local
const envFile = readFileSync('.env.local', 'utf-8');
for (const line of envFile.split('\n')) {
  const match = line.match(/^([^=#]+)=(.*)$/);
  if (match && !process.env[match[1]!]) process.env[match[1]!] = match[2]!;
}

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index !== -1 && process.argv[index + 1] ? process.argv[index + 1]! : fallback;
}

const ROOM_CODE = process.argv[2]?.toUpperCase();
const BASE_URL = option('base', 'http://localhost:3000');
const MOVE_DELAY_MS = Number(option('delay', '1500'));
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

interface StandIn {
  id: string;
  name: string;
  token: string;
  memory: BotMemory;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function signIn(email: string, password: string): Promise<string> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) {
    throw new Error(`sign-in failed for ${email}: ${body.error_description ?? body.msg ?? response.status}`);
  }
  return body.access_token as string;
}

async function api<T>(standIn: StandIn, path: string, init?: { method?: string; body?: unknown }): Promise<{ ok: boolean; status: number; data: T | null; error: string | null }> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${standIn.token}`,
      ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const body = await response.json().catch(() => null);
  return {
    ok: response.ok,
    status: response.status,
    data: (body?.data ?? null) as T | null,
    error: body?.error?.message ?? null,
  };
}

async function main() {
  if (!ROOM_CODE) {
    console.error('Usage: npx tsx scripts/usurper-fake-players.ts <ROOM_CODE> [--base URL] [--delay ms]');
    process.exit(1);
  }

  const service = serviceClientFromEnv();

  const { data: room } = await service.from('rooms').select('*').eq('code', ROOM_CODE).single();
  if (!room) {
    console.error('Room not found:', ROOM_CODE);
    process.exit(1);
  }
  if (room.game_type !== 'usurper') {
    console.error(`Room ${ROOM_CODE} is not a Usurper room.`);
    process.exit(1);
  }

  // Who sits in the room already
  const { data: seated } = await service
    .from('room_players')
    .select('player_id, players!inner(username)')
    .eq('room_id', room.id);
  const seatedUsernames = new Set(
    (seated ?? []).map((rp: { players: { username: string } | { username: string }[] }) =>
      Array.isArray(rp.players) ? rp.players[0]?.username : rp.players?.username
    )
  );

  // The stand-ins already seated keep playing; new ones take the empty seats
  const standIns: StandIn[] = [];
  let free = room.expected_players - (seated ?? []).length;
  for (const name of BOT_NAMES) {
    const alreadySeated = seatedUsernames.has(`bot_${name}`);
    if (!alreadySeated && (free <= 0 || room.status !== 'waiting')) continue;

    const bot = await ensureBot(service, { name });
    const standIn: StandIn = {
      id: bot.id,
      name: bot.display_name,
      token: await signIn(bot.email, bot.password),
      memory: newMemory(),
    };

    if (!alreadySeated) {
      const joined = await api(standIn, `/api/rooms/${ROOM_CODE}/join`, { method: 'POST' });
      if (!joined.ok) {
        console.error(`  ✗ ${standIn.name} could not join: ${joined.error}`);
        continue;
      }
      free -= 1;
      console.log(`  ✓ ${standIn.name} took a seat`);
    }
    standIns.push(standIn);
  }

  if (standIns.length === 0) {
    console.error('No stand-in has a seat in this room.');
    process.exit(1);
  }
  console.log(`\n${standIns.length} stand-in(s) in room ${ROOM_CODE}. Waiting for the game to start…`);

  // Wait for the manager to start the game
  let gameId: string | null = null;
  while (!gameId) {
    const found = await api<{ has_game: boolean; game_id: string | null }>(standIns[0]!, `/api/rooms/${ROOM_CODE}/game`);
    if (found.status === 404 || found.status === 403) {
      console.error('The room is gone.');
      process.exit(1);
    }
    gameId = found.data?.has_game ? found.data.game_id : null;
    if (!gameId) await sleep(1500);
  }
  console.log(`Game ${gameId} started.\n`);

  // Play: one move per pass, by whichever stand-in has one
  let lastBeat = 0;
  for (;;) {
    if (Date.now() - lastBeat > 20_000) {
      lastBeat = Date.now();
      await Promise.all(standIns.map((s) => api(s, '/api/players/heartbeat', { method: 'POST' })));
    }

    let over = false;
    let moved = false;
    for (const standIn of standIns) {
      const fetched = await api<UsurperGameResponse>(standIn, `/api/usurper/${gameId}`);
      if (!fetched.data) continue;
      if (fetched.data.view.phase === 'game_over') {
        over = true;
        break;
      }

      const move = decideMove(fetched.data.view, standIn.memory, Math.random);
      if (!move) continue;

      await sleep(MOVE_DELAY_MS);
      const result = await api<UsurperGameResponse>(standIn, `/api/usurper/${gameId}/action`, {
        method: 'POST',
        body: move,
      });
      if (result.ok) {
        remember(standIn.memory, fetched.data.view, move);
        console.log(`  ${standIn.name}: ${JSON.stringify(move)}`);
        moved = true;
      } else if (result.status !== 409) {
        // 409: the game moved on between the read and the move
        console.error(`  ✗ ${standIn.name}: ${result.error}`);
      }
    }

    if (over) break;
    if (!moved) await sleep(1000);
  }

  const final = await api<UsurperGameResponse>(standIns[0]!, `/api/usurper/${gameId}`);
  const view = final.data?.view;
  console.log(`\nGame over: ${view?.winner ?? 'no winner'} (${view?.win_reason ?? 'unknown'}).`);
}

main().catch((err) => {
  console.error('Failed:', err);
  process.exit(1);
});
