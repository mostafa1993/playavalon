/**
 * The stats dashboard's data: which games count, each player's numbers, the
 * page's aggregates, the chat's tables and its SQL runner.
 */

import { describe, it, expect } from 'vitest';
import { buildStats, setupLabel, type RawStats } from '@/lib/stats/build';
import { awards, botsVsPeople, countOutcomes, filterGames, gameNights, headline, nightOf, outcomesBy, playerRows, gamesPlayed, roleWinRates } from '@/lib/stats/aggregate';
import { buildChatTables } from '@/lib/stats/chat-tables';
import { refusal, runQuery } from '@/lib/stats/sql-runner';
import { trimHistory, HISTORY_TURNS } from '@/lib/stats/chat';
import { takeQuestion } from '@/lib/stats/chat-quota';
import { summaryText } from '@/lib/stats/chat-summary';
import { mergeSamePlayers } from '@/lib/stats/same-player';
import type { StatsGame } from '@/lib/stats/types';

const P = { ali: 'p-ali', sara: 'p-sara', reza: 'p-reza', mina: 'p-mina', bot: 'p-bot', bot2: 'p-bot2' };

function raw(): RawStats {
  const seat = (room: string, player: string, role: 'good' | 'evil', special: string) => ({ room_id: room, player_id: player, role, special_role: special });
  return {
    games: [
      // g1: good wins; the assassin misses.
      { id: 'g1', room_id: 'r1', player_count: 5, winner: 'good', win_reason: '3_quest_successes', assassin_guess_id: P.sara, lady_enabled: false, ended_at: '2026-11-20T21:00:00Z', created_at: '2026-11-20T20:00:00Z', quest_results: [{ quest: 1, result: 'success', fail_count: 0, team_member_ids: [P.ali, P.sara] }] },
      // g2: the assassin finds Merlin (Ali), just after midnight: same game night.
      { id: 'g2', room_id: 'r2', player_count: 5, winner: 'evil', win_reason: 'assassin_found_merlin', assassin_guess_id: P.ali, lady_enabled: true, ended_at: '2026-11-21T01:30:00Z', created_at: '2026-11-21T00:30:00Z', quest_results: [{ quest: 1, result: 'fail', fail_count: 1, team_member_ids: [P.ali, P.reza] }] },
      // g3: bots only: a test, not counted.
      { id: 'g3', room_id: 'r3', player_count: 5, winner: 'evil', win_reason: '3_quest_failures', assassin_guess_id: null, lady_enabled: false, ended_at: '2026-11-22T20:00:00Z', created_at: '2026-11-22T19:00:00Z', quest_results: [] },
      // g4: no winner: not counted.
      { id: 'g4', room_id: 'r4', player_count: 5, winner: null, win_reason: null, assassin_guess_id: null, lady_enabled: false, ended_at: null, created_at: '2026-11-22T19:00:00Z', quest_results: [] },
    ],
    rooms: [
      { id: 'r1', role_config: { merlin: true } },
      { id: 'r2', role_config: { merlin: true, mordred: true, merlin_decoy_enabled: true } },
      { id: 'r3', role_config: { merlin: true } },
      { id: 'r4', role_config: { merlin: true } },
    ],
    roles: [
      seat('r1', P.ali, 'good', 'merlin'), seat('r1', P.mina, 'good', 'servant'), seat('r1', P.bot, 'good', 'servant'), seat('r1', P.sara, 'evil', 'assassin'), seat('r1', P.reza, 'evil', 'minion'),
      seat('r2', P.ali, 'good', 'merlin'), seat('r2', P.mina, 'good', 'servant'), seat('r2', P.bot, 'good', 'servant'), seat('r2', P.sara, 'evil', 'assassin'), seat('r2', P.reza, 'evil', 'mordred'),
      seat('r3', P.bot, 'good', 'merlin'), seat('r3', P.bot2, 'evil', 'assassin'),
    ],
    players: [
      { id: P.ali, display_name: 'Ali', username: 'ali' },
      { id: P.sara, display_name: 'Sara', username: 'sara' },
      { id: P.reza, display_name: 'Reza', username: 'reza' },
      { id: P.mina, display_name: 'Mina', username: 'mina' },
      { id: P.bot, display_name: 'Parisa', username: 'bot_parisa' },
      { id: P.bot2, display_name: 'Koorosh', username: 'bot_koorosh' },
    ],
    proposals: [
      { id: 'q1', game_id: 'g1', quest_number: 1, proposal_number: 1, leader_id: P.ali, team_member_ids: [P.ali, P.sara], status: 'rejected' },
      { id: 'q2', game_id: 'g1', quest_number: 1, proposal_number: 2, leader_id: P.mina, team_member_ids: [P.ali, P.mina], status: 'approved' },
      { id: 'q3', game_id: 'g2', quest_number: 1, proposal_number: 1, leader_id: P.reza, team_member_ids: [P.ali, P.reza], status: 'approved' },
    ],
    votes: [
      // Mina: rejects the team with Sara (right), approves the clean one (right), approves Reza's (wrong).
      { proposal_id: 'q1', player_id: P.mina, vote: 'reject' },
      { proposal_id: 'q2', player_id: P.mina, vote: 'approve' },
      { proposal_id: 'q3', player_id: P.mina, vote: 'approve' },
      // Merlin's votes are not reads.
      { proposal_id: 'q1', player_id: P.ali, vote: 'reject' },
    ],
    questActions: [
      { game_id: 'g1', player_id: P.ali, action: 'success' },
      { game_id: 'g1', player_id: P.mina, action: 'success' },
      { game_id: 'g2', player_id: P.ali, action: 'success' },
      { game_id: 'g2', player_id: P.reza, action: 'fail' },
    ],
    quiz: [
      { game_id: 'g1', voter_player_id: P.mina, suspected_player_id: P.ali },
      { game_id: 'g1', voter_player_id: P.sara, suspected_player_id: P.mina },
    ],
    lady: [{ game_id: 'g2', quest_number: 2, investigator_id: P.mina, target_id: P.reza, result: 'evil' }],
  };
}

describe('buildStats', () => {
  const { games, names } = buildStats(raw(), new Date('2026-11-27T00:00:00Z'));

  it('counts finished games with a winner and a person at the table', () => {
    expect(games.map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(names[P.bot2]).toBeUndefined();
    expect(names[P.bot]).toBe('Parisa');
  });

  it('labels setups, options and outcomes', () => {
    expect(games[0]!.setup).toBe('Merlin & Assassin');
    expect(games[1]!.setup).toBe('Merlin & Assassin + Mordred');
    expect(games[1]!.options).toEqual(['Lady of the Lake', 'Merlin decoy']);
    expect(games.map((g) => g.outcome)).toEqual(['good', 'evil_merlin']);
    expect(setupLabel({ merlin: true, percival: true, morgana: true, oberon: 'chaos' })).toBe('Merlin & Assassin + Percival & Morgana + Chaos Oberon');
  });

  it("counts each player's quests, reads, cards and quiz guesses", () => {
    const mina = games[0]!.players.find((p) => p.id === P.mina)!;
    expect(mina).toMatchObject({ team: 'good', won: true, questTeams: 1, readVotes: 2, readRight: 2, questCards: 1, fails: 0, quizGuesses: 1, quizRight: 1 });
    const ali = games[0]!.players.find((p) => p.id === P.ali)!;
    expect(ali.readVotes).toBe(0);
    const reza2 = games[1]!.players.find((p) => p.id === P.reza)!;
    expect(reza2).toMatchObject({ team: 'evil', role: 'mordred', won: true, questCards: 1, fails: 1 });
    expect(games[1]!.players.find((p) => p.id === P.mina)!).toMatchObject({ readVotes: 1, readRight: 0 });
    expect(games[0]!.players.find((p) => p.id === P.bot)!.isBot).toBe(true);
  });
});

describe('two accounts of one person', () => {
  // Reza's second account played g2; read as Reza, he has both games.
  const second = 'p-reza-2';
  const r = raw();
  r.roles = r.roles.map((s) => (s.room_id === 'r2' && s.player_id === P.reza ? { ...s, player_id: second } : s));
  r.players.push({ id: second, display_name: 'Reza', username: 'reza2' });
  r.proposals = r.proposals.map((p) => (p.id === 'q3' ? { ...p, leader_id: second, team_member_ids: [P.ali, second] } : p));
  r.games = r.games.map((g) => (g.id === 'g2' ? { ...g, quest_results: [{ quest: 1, result: 'fail', fail_count: 1, team_member_ids: [P.ali, second] }] } : g));
  r.questActions = r.questActions.map((a) => (a.player_id === P.reza ? { ...a, player_id: second } : a));
  const merged = mergeSamePlayers(r, { [second]: P.reza });

  it('count as one player, with every game of both', () => {
    expect(merged.players.map((p) => p.id)).not.toContain(second);
    const { games, names } = buildStats(merged, new Date('2026-11-27T00:00:00Z'));
    expect(names[second]).toBeUndefined();
    expect(games.map((g) => g.players.some((p) => p.id === P.reza))).toEqual([true, true]);
    expect(games[1]!.players.find((p) => p.id === P.reza)!).toMatchObject({ role: 'mordred', questTeams: 1, questCards: 1, fails: 1 });
    expect(JSON.stringify(merged)).not.toContain(second);
  });
});

describe('which games count', () => {
  const late = '2026-11-20T21:00:00Z';
  const base = raw();
  const withGame = (id: string, ended: string, botUsername: string): RawStats => {
    const r = raw();
    r.games.push({ id, room_id: `room-${id}`, player_count: 2, winner: 'good', win_reason: '3_quest_successes', assassin_guess_id: null, lady_enabled: false, ended_at: ended, created_at: ended, quest_results: [] });
    r.rooms.push({ id: `room-${id}`, role_config: { merlin: true } });
    r.players.push({ id: `bot-${id}`, display_name: 'Bot', username: botUsername });
    r.roles.push({ room_id: `room-${id}`, player_id: P.ali, role: 'good', special_role: 'merlin' }, { room_id: `room-${id}`, player_id: `bot-${id}`, role: 'evil', special_role: 'assassin' });
    return r;
  };
  const ids = (r: RawStats) => buildStats(r).games.map((g) => g.id);

  it('leaves out games with a rule bot', () => {
    expect(ids(withGame('rule', late, 'bot_erin'))).toEqual(ids(base));
  });

  it('counts Alice to Diana only once they were smart', () => {
    expect(ids(withGame('early', '2026-11-14T15:55:00Z', 'bot_alice'))).not.toContain('early');
    expect(ids(withGame('smart', '2026-11-15T20:11:00Z', 'bot_alice'))).toContain('smart');
    expect(ids(withGame('parisa', late, 'bot_parisa'))).toContain('parisa');
  });

  it('the chat sees the same games', () => {
    const r = withGame('rule', late, 'bot_erin');
    const games = buildChatTables(r).find((t) => t.name === 'games')!.rows.map((row) => row[0]);
    expect(games).toEqual(ids(r));
  });
});

describe('aggregates', () => {
  const { games, names } = buildStats(raw());

  it('a game night runs past midnight', () => {
    expect(nightOf('2026-11-21T01:30:00Z', 'UTC')).toBe('2026-11-20');
    expect(gameNights(games, 'UTC')).toEqual([{ night: '2026-11-20', games: 2 }]);
    expect(filterGames(games, { period: { kind: 'night', night: '2026-11-20' }, setup: null }, Date.now(), 'UTC')).toHaveLength(2);
    expect(filterGames(games, { period: { kind: 'all' }, setup: 'Merlin & Assassin + Mordred' }, Date.now())).toHaveLength(1);
    expect(filterGames(games, { period: { kind: 'days', days: 30 }, setup: null }, new Date('2027-02-01').getTime())).toHaveLength(0);
  });

  it('counts how games end, overall and by group', () => {
    expect(countOutcomes(games)).toEqual({ good: 1, evil_quests: 0, evil_merlin: 1, evil_rejections: 0, total: 2 });
    const h = headline(games, 'UTC');
    expect(h).toMatchObject({ games: 2, nights: 1, players: 4, goodWinRate: 0.5, assassinHits: 1, assassinations: 2 });
    expect(outcomesBy(games, (g) => (g.options.length ? g.options : ['none'])).map((r) => r.key).sort()).toEqual(['Lady of the Lake', 'Merlin decoy', 'none']);
  });

  it("gives each player's record and roles", () => {
    const ali = playerRows(games, names).find((r) => r.id === P.ali)!;
    expect(ali).toMatchObject({ games: 2, wins: 1, goodGames: 2, goodWins: 1, evilGames: 0, roles: { merlin: 2 } });
    expect(roleWinRates(games).find((r) => r.role === 'merlin')).toEqual({ role: 'merlin', team: 'good', games: 2, wins: 1 });
  });

  it('awards need their minimum, and rank by rate', () => {
    const list = awards(games, names);
    const merlin = list.find((a) => a.id === 'merlin')!;
    expect(merlin.leaders).toEqual([{ id: P.ali, name: 'Ali', isBot: false, value: 0.5, detail: '1 of 2 games as Merlin', rank: 1 }]);
    const assassin = list.find((a) => a.id === 'assassin')!;
    expect(assassin.leaders[0]).toMatchObject({ name: 'Sara', value: 0.5 });
    expect(list.find((a) => a.id === 'reader')!.leaders).toEqual([]); // 3 votes < 15
  });

  it('the Hall of fame is for players with 10 games', () => {
    expect(gamesPlayed(games).get(P.ali)).toBe(2);
    const onlySara = awards(games, names, new Map([[P.sara, 10], [P.ali, 9]]));
    expect(onlySara.find((a) => a.id === 'merlin')!.leaders).toEqual([]);
    expect(onlySara.find((a) => a.id === 'assassin')!.leaders[0]).toMatchObject({ name: 'Sara' });
  });

  it('ranks by rate, then count, then games played; a full tie shares a place', () => {
    // Five games; wins: a 5, b 4, c 4, d 4, e 3, f 2. b has more games of all time than c and d.
    const wins: Record<string, number> = { a: 5, b: 4, c: 4, d: 4, e: 3, f: 2 };
    const five = [0, 1, 2, 3, 4].map(
      (i) => ({ id: `w${i}`, quests: 0, players: Object.keys(wins).map((id) => ({ id, isBot: false, won: i < wins[id]! })) }) as unknown as StatsGame
    );
    const played = new Map(Object.keys(wins).map((id) => [id, id === 'b' ? 30 : 20]));
    const winner = awards(five, { a: 'A', b: 'B', c: 'C', d: 'D', e: 'E', f: 'F' }, played).find((a) => a.id === 'winner')!;
    expect(winner.leaders.map((l) => [l.name, l.rank])).toEqual([['A', 1], ['B', 2], ['C', 3], ['D', 3]]);
  });

  it('splits AI players from people', () => {
    const { people, bots } = botsVsPeople(games);
    expect(bots).toEqual({ seats: 2, wins: 1, goodSeats: 2, goodWins: 1, evilSeats: 0, evilWins: 0 });
    expect(people.seats).toBe(8);
  });

  it('the chat summary names the numbers', () => {
    const text = summaryText(buildStats(raw()));
    expect(text).toContain('All finished games: 2');
    expect(text).toContain('Ali: 2; 1; good 1/2; evil 0/0; Merlin 2');
  });
});

describe('the chat tables and queries', () => {
  const tables = buildChatTables(raw());

  it('hold the counted games only, and no one quest card', () => {
    const t = Object.fromEntries(tables.map((x) => [x.name, x]));
    expect(t.games!.rows.map((r) => r[0])).toEqual(['g1', 'g2']);
    expect(t.seats!.rows).toHaveLength(10);
    expect(t.players!.rows.map((r) => r[1])).not.toContain('Koorosh');
    expect(tables.some((x) => x.columns.includes('action'))).toBe(false);
    expect(t.quests!.rows).toEqual([['g1', 1, 'success', 0, 2], ['g2', 1, 'fail', 1, 2]]);
  });

  it('runs a query in a worker', async () => {
    const r = await runQuery(
      tables,
      `SELECT p.name, COUNT(*) AS games, SUM(s.won) AS wins FROM seats s JOIN players p USING (player_id)
       WHERE s.role = 'merlin' GROUP BY p.name;`
    );
    expect(r.columns).toEqual(['name', 'games', 'wins']);
    expect(r.rows).toEqual([['Ali', 2, 1]]);
    expect(r.total).toBe(1);
  });

  it('refuses anything but one read statement, and reports SQL errors', async () => {
    expect(refusal('DELETE FROM games')).toMatch(/only SELECT/);
    expect(refusal('SELECT 1; DROP TABLE games')).toMatch(/one statement/);
    expect(refusal('  with x as (select 1) select * from x ; ')).toBeNull();
    await expect(runQuery(tables, 'SELECT nope FROM games')).rejects.toThrow(/no such column/);
  });

  it('stops a query that runs too long', async () => {
    const started = Date.now();
    await expect(
      runQuery(tables, 'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT COUNT(*) FROM n', 500)
    ).rejects.toThrow(/longer than/);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});

describe('the chat', () => {
  it('keeps the last ten turns, and fits them in its budget', () => {
    const turns = Array.from({ length: 14 }, (_, i) => ({ question: `q${i}`, answer: `a${i}` }));
    const kept = trimHistory(turns);
    expect(kept).toHaveLength(HISTORY_TURNS);
    expect(kept[0]!.question).toBe('q4');
    const long = Array.from({ length: 5 }, (_, i) => ({ question: `q${i}`, answer: 'x'.repeat(2500) }));
    expect(trimHistory(long).map((t) => t.question)).toEqual(['q3', 'q4']);
    expect(trimHistory([{ question: 'q', answer: '' }, null as never])).toEqual([]);
  });

  it('counts questions a day', () => {
    const day = new Date('2026-11-27T10:00:00Z');
    let last = takeQuestion('u-quota', day);
    for (let i = 1; i < 30; i += 1) last = takeQuestion('u-quota', day);
    expect(last).toMatchObject({ ok: true, left: 0 });
    expect(takeQuestion('u-quota', day).ok).toBe(false);
    expect(takeQuestion('u-quota', new Date('2026-11-28T10:00:00Z')).ok).toBe(true);
  });
});
