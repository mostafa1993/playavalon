/**
 * Finished games as the stats dashboard sees them, built from the database's
 * rows (load.ts reads them). Pure: the tests feed it rows directly.
 *
 * Counted: games over with a winner, at least one person at the table, and no
 * rule bot (`counted`: a game of bots only, or with a rule bot, was a test).
 * Each player's numbers in a game are what the
 * dashboard's awards need; nothing secret of a game still running is in it.
 */

import type { Outcome, StatsGame, StatsPayload, StatsPlayerGame, Team } from './types';

export interface RawStats {
  games: Array<{
    id: string;
    room_id: string;
    player_count: number;
    winner: string | null;
    win_reason: string | null;
    assassin_guess_id: string | null;
    lady_enabled: boolean | null;
    ended_at: string | null;
    created_at: string;
    quest_results: Array<{ quest: number; result: string; fail_count: number; team_member_ids?: string[] }> | null;
  }>;
  rooms: Array<{ id: string; role_config: Record<string, unknown> | null }>;
  roles: Array<{ room_id: string; player_id: string; role: string; special_role: string | null }>;
  players: Array<{ id: string; display_name: string | null; username: string | null }>;
  proposals: Array<{
    id: string;
    game_id: string;
    quest_number: number;
    proposal_number: number;
    leader_id: string;
    team_member_ids: string[] | null;
    status: string;
  }>;
  votes: Array<{ proposal_id: string; player_id: string; vote: string }>;
  questActions: Array<{ game_id: string; player_id: string; action: string }>;
  quiz: Array<{ game_id: string; voter_player_id: string; suspected_player_id: string | null }>;
  lady: Array<{ game_id: string; quest_number: number; investigator_id: string; target_id: string; result: string }>;
}

const BOT_PREFIX = 'bot_';

/**
 * The smart bots (the LLM player with a voice), and since when: Alice, Bob,
 * Charlie and Diana turned smart with the deploy of 24d55c4, then were renamed
 * Parisa, Koorosh, Dariush and Mandana (new accounts). Every other bot is a
 * rule bot, and so was every bot before that deploy.
 */
const SMART_BOTS = new Set(['bot_alice', 'bot_bob', 'bot_charlie', 'bot_diana', 'bot_parisa', 'bot_koorosh', 'bot_dariush', 'bot_mandana']);
const SMART_SINCE = '2026-11-15T16:44:00Z';

/**
 * Whether a game counts: over, with a winner, at least one person at the
 * table, and no bot in it but a smart one (a game with a rule bot was a test).
 */
export function counted(raw: RawStats): Set<string> {
  const usernames = new Map(raw.players.map((p) => [p.id, p.username ?? '']));
  const seats = groupBy(raw.roles, (r) => r.room_id);
  const smartSince = Date.parse(SMART_SINCE);
  return new Set(
    raw.games
      .filter((g) => {
        if (g.winner !== 'good' && g.winner !== 'evil') return false;
        const names = (seats.get(g.room_id) ?? []).map((s) => usernames.get(s.player_id) ?? '');
        const bots = names.filter((n) => n.startsWith(BOT_PREFIX));
        if (bots.length === names.length) return false;
        const ended = Date.parse(g.ended_at ?? g.created_at);
        return bots.every((b) => SMART_BOTS.has(b) && ended >= smartSince);
      })
      .map((g) => g.id)
  );
}

export function buildStats(raw: RawStats, now = new Date()): StatsPayload {
  const roomConfig = new Map(raw.rooms.map((r) => [r.id, r.role_config ?? {}]));
  const usernames = new Map(raw.players.map((p) => [p.id, p.username ?? '']));
  const isBot = (id: string) => (usernames.get(id) ?? '').startsWith(BOT_PREFIX);
  const rolesByRoom = groupBy(raw.roles, (r) => r.room_id);
  const proposalsByGame = groupBy(raw.proposals, (p) => p.game_id);
  const votesByProposal = groupBy(raw.votes, (v) => v.proposal_id);
  const actionsByGame = groupBy(raw.questActions, (a) => a.game_id);
  const quizByGame = groupBy(raw.quiz, (q) => q.game_id);

  const keep = counted(raw);
  const games: StatsGame[] = [];
  for (const g of raw.games) {
    if (!keep.has(g.id) || (g.winner !== 'good' && g.winner !== 'evil')) continue;
    const seats = rolesByRoom.get(g.room_id) ?? [];

    const config = roomConfig.get(g.room_id) ?? {};
    const teamOf = new Map<string, Team>(seats.map((s) => [s.player_id, s.role === 'evil' ? 'evil' : 'good']));
    const merlin = seats.find((s) => s.special_role === 'merlin')?.player_id ?? null;
    const proposals = proposalsByGame.get(g.id) ?? [];
    const approved = proposals.filter((p) => p.status === 'approved');

    const players: StatsPlayerGame[] = seats.map((s) => {
      const team = teamOf.get(s.player_id)!;
      const p: StatsPlayerGame = {
        id: s.player_id,
        team,
        role: s.special_role ?? (team === 'evil' ? 'minion' : 'servant'),
        won: team === g.winner,
        isBot: isBot(s.player_id),
        questTeams: approved.filter((a) => (a.team_member_ids ?? []).includes(s.player_id)).length,
        readVotes: 0,
        readRight: 0,
        questCards: 0,
        fails: 0,
        quizGuesses: 0,
        quizRight: 0,
      };
      return p;
    });
    const byId = new Map(players.map((p) => [p.id, p]));

    // Reading the table: a good player (Merlin knows, so not Merlin) voting on a resolved team.
    for (const prop of proposals) {
      if (prop.status !== 'approved' && prop.status !== 'rejected') continue;
      const evilOnTeam = (prop.team_member_ids ?? []).some((id) => teamOf.get(id) === 'evil');
      for (const v of votesByProposal.get(prop.id) ?? []) {
        const p = byId.get(v.player_id);
        if (!p || p.team !== 'good' || p.role === 'merlin') continue;
        p.readVotes += 1;
        if ((v.vote === 'reject') === evilOnTeam) p.readRight += 1;
      }
    }
    for (const a of actionsByGame.get(g.id) ?? []) {
      const p = byId.get(a.player_id);
      if (!p) continue;
      p.questCards += 1;
      if (a.action === 'fail') p.fails += 1;
    }
    if (merlin) {
      for (const q of quizByGame.get(g.id) ?? []) {
        const p = byId.get(q.voter_player_id);
        if (!p || p.id === merlin || !q.suspected_player_id) continue;
        p.quizGuesses += 1;
        if (q.suspected_player_id === merlin) p.quizRight += 1;
      }
    }

    games.push({
      id: g.id,
      endedAt: g.ended_at ?? g.created_at,
      playerCount: g.player_count,
      setup: setupLabel(config),
      options: optionLabels(config, !!g.lady_enabled),
      outcome: outcomeOf(g.winner, g.win_reason),
      assassination: !!g.assassin_guess_id,
      quests: approved.length,
      players,
    });
  }

  games.sort((a, b) => a.endedAt.localeCompare(b.endedAt));
  const inGames = new Set(games.flatMap((g) => g.players.map((p) => p.id)));
  const names: Record<string, string> = {};
  for (const p of raw.players) {
    if (inGames.has(p.id)) names[p.id] = p.display_name || p.username || 'Player';
  }
  return { games, names, generatedAt: now.toISOString() };
}

export function outcomeOf(winner: string, reason: string | null): Outcome {
  if (winner === 'good') return 'good';
  if (reason === 'assassin_found_merlin') return 'evil_merlin';
  if (reason === '5_rejections') return 'evil_rejections';
  return 'evil_quests';
}

/** The roles in play, e.g. "Merlin & Assassin + Percival & Morgana + Mordred". */
export function setupLabel(config: Record<string, unknown>): string {
  const parts = ['Merlin & Assassin'];
  if (config.percival && config.morgana) parts.push('Percival & Morgana');
  else {
    if (config.percival) parts.push('Percival');
    if (config.morgana) parts.push('Morgana');
  }
  if (config.mordred) parts.push('Mordred');
  if (config.oberon === 'standard') parts.push('Oberon');
  if (config.oberon === 'chaos') parts.push('Chaos Oberon');
  if (config.lunatic) parts.push('Lunatic');
  if (config.brute) parts.push('Brute');
  return parts.join(' + ');
}

export function optionLabels(config: Record<string, unknown>, ladyEnabled: boolean): string[] {
  const out: string[] = [];
  if (ladyEnabled || config.ladyOfLake) out.push('Lady of the Lake');
  if (config.merlin_decoy_enabled) out.push('Merlin decoy');
  if (config.merlin_split_intel_enabled || config.oberon_split_intel_enabled) out.push('Split intel');
  if (config.evil_ring_visibility_enabled) out.push('Evil ring');
  return out;
}

export function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k);
    if (list) list.push(item);
    else out.set(k, [item]);
  }
  return out;
}
