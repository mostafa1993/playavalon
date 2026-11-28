/**
 * The finished games' rows, read with the service role (the game tables are
 * server-only, 033), for the stats dashboard and its chat. Kept for a minute,
 * so a crowd opening the page reads the database once.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { buildStats, type RawStats } from './build';
import { mergeSamePlayers } from './same-player';
import type { StatsPayload } from './types';

/** PostgREST returns at most this many rows a request. */
const PAGE = 1000;
/** Ids in one `in` filter, so the URL stays short. */
const CHUNK = 100;
const CACHE_MS = 60_000;

let cached: { at: number; raw: RawStats; stats: StatsPayload } | null = null;
let inFlight: Promise<{ raw: RawStats; stats: StatsPayload }> | null = null;

/** The rows and the dashboard's data, at most a minute old. */
export async function loadStats(client: SupabaseClient): Promise<{ raw: RawStats; stats: StatsPayload }> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached;
  inFlight ??= (async () => {
    try {
      const raw = mergeSamePlayers(await readRaw(client));
      const stats = buildStats(raw);
      cached = { at: Date.now(), raw, stats };
      return cached;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

async function readRaw(client: SupabaseClient): Promise<RawStats> {
  const games = await pages<RawStats['games'][number]>((from, to) =>
    client
      .from('games')
      .select('id, room_id, player_count, winner, win_reason, assassin_guess_id, lady_enabled, ended_at, created_at, quest_results')
      .eq('phase', 'game_over')
      .not('winner', 'is', null)
      .order('created_at')
      .range(from, to)
  );
  const gameIds = games.map((g) => g.id);
  const roomIds = [...new Set(games.map((g) => g.room_id))];

  const [rooms, roles, proposals, questActions, quiz, lady] = await Promise.all([
    inChunks(roomIds, (ids) => pages<RawStats['rooms'][number]>((f, t) => client.from('rooms').select('id, role_config').in('id', ids).range(f, t))),
    inChunks(roomIds, (ids) =>
      pages<RawStats['roles'][number]>((f, t) => client.from('player_roles').select('room_id, player_id, role, special_role').in('room_id', ids).range(f, t))
    ),
    inChunks(gameIds, (ids) =>
      pages<RawStats['proposals'][number]>((f, t) =>
        client
          .from('team_proposals')
          .select('id, game_id, quest_number, proposal_number, leader_id, team_member_ids, status')
          .in('game_id', ids)
          .order('id')
          .range(f, t)
      )
    ),
    inChunks(gameIds, (ids) =>
      pages<RawStats['questActions'][number]>((f, t) => client.from('quest_actions').select('game_id, player_id, action').in('game_id', ids).order('id').range(f, t))
    ),
    inChunks(gameIds, (ids) =>
      pages<RawStats['quiz'][number]>((f, t) =>
        client.from('merlin_quiz_votes').select('game_id, voter_player_id, suspected_player_id').in('game_id', ids).order('id').range(f, t)
      )
    ),
    inChunks(gameIds, (ids) =>
      pages<RawStats['lady'][number]>((f, t) =>
        client.from('lady_investigations').select('game_id, quest_number, investigator_id, target_id, result').in('game_id', ids).order('id').range(f, t)
      )
    ),
  ]);

  const resolved = proposals.filter((p) => p.status !== 'pending').map((p) => p.id);
  const votes = await inChunks(resolved, (ids) =>
    pages<RawStats['votes'][number]>((f, t) => client.from('votes').select('proposal_id, player_id, vote').in('proposal_id', ids).order('id').range(f, t))
  );
  const playerIds = [...new Set(roles.map((r) => r.player_id))];
  const players = await inChunks(playerIds, (ids) =>
    pages<RawStats['players'][number]>((f, t) => client.from('players').select('id, display_name, username').in('id', ids).range(f, t))
  );

  return { games, rooms, roles, players, proposals, votes, questActions, quiz, lady };
}

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

async function pages<T>(query: (from: number, to: number) => Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

async function inChunks<T>(ids: string[], read: (ids: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) out.push(...(await read(ids.slice(i, i + CHUNK))));
  return out;
}
