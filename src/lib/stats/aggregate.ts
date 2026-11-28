/**
 * What the stats dashboard shows, computed from the finished games (pure; the
 * page runs it again whenever a filter changes).
 */

import { OUTCOMES, type Outcome, type StatsGame, type StatsPlayerGame } from './types';

// ─── Filters ────────────────────────────────────────────────────────────────

export type Period = { kind: 'all' } | { kind: 'days'; days: number } | { kind: 'night'; night: string };

export interface Filter {
  period: Period;
  /** A setup label, or null for every setup. */
  setup: string | null;
}

/** A game night runs into the small hours: a game ending before 08:00 belongs to the evening before. */
const NIGHT_CUTOFF_HOURS = 8;

/** The game night (YYYY-MM-DD, local to `timeZone`) a game ending at `iso` belongs to. */
export function nightOf(iso: string, timeZone?: string): string {
  const shifted = new Date(new Date(iso).getTime() - NIGHT_CUTOFF_HOURS * 3_600_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(shifted);
}

export function filterGames(games: readonly StatsGame[], f: Filter, now: number, timeZone?: string): StatsGame[] {
  return games.filter((g) => {
    if (f.setup && g.setup !== f.setup) return false;
    if (f.period.kind === 'days') return new Date(g.endedAt).getTime() >= now - f.period.days * 86_400_000;
    if (f.period.kind === 'night') return nightOf(g.endedAt, timeZone) === f.period.night;
    return true;
  });
}

/** Game nights, newest first, with their game counts. */
export function gameNights(games: readonly StatsGame[], timeZone?: string): Array<{ night: string; games: number }> {
  const count = new Map<string, number>();
  for (const g of games) {
    const n = nightOf(g.endedAt, timeZone);
    count.set(n, (count.get(n) ?? 0) + 1);
  }
  return [...count].map(([night, n]) => ({ night, games: n })).sort((a, b) => b.night.localeCompare(a.night));
}

/** Setups, the most played first. */
export function setups(games: readonly StatsGame[]): Array<{ setup: string; games: number }> {
  const count = new Map<string, number>();
  for (const g of games) count.set(g.setup, (count.get(g.setup) ?? 0) + 1);
  return [...count].map(([setup, n]) => ({ setup, games: n })).sort((a, b) => b.games - a.games || a.setup.localeCompare(b.setup));
}

// ─── How games end ──────────────────────────────────────────────────────────

export type OutcomeCounts = Record<Outcome, number> & { total: number };

export function countOutcomes(games: readonly StatsGame[]): OutcomeCounts {
  const c = { good: 0, evil_quests: 0, evil_merlin: 0, evil_rejections: 0, total: games.length };
  for (const g of games) c[g.outcome] += 1;
  return c;
}

/** Outcome counts per group (setup, table size, option), the biggest group first. */
export function outcomesBy(
  games: readonly StatsGame[],
  keys: (g: StatsGame) => string[],
  order: 'size' | 'key' = 'size',
): Array<{ key: string; counts: OutcomeCounts }> {
  const groups = new Map<string, StatsGame[]>();
  for (const g of games) {
    for (const k of keys(g)) {
      const list = groups.get(k);
      if (list) list.push(g);
      else groups.set(k, [g]);
    }
  }
  const rows = [...groups].map(([key, gs]) => ({ key, counts: countOutcomes(gs) }));
  return order === 'size'
    ? rows.sort((a, b) => b.counts.total - a.counts.total || a.key.localeCompare(b.key))
    : rows.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
}

export interface Headline {
  games: number;
  nights: number;
  players: number;
  goodWinRate: number | null;
  evilWins: number;
  evilByQuests: number;
  evilByMerlin: number;
  /** The assassin found Merlin, of the games that reached the assassination. */
  assassinHits: number;
  assassinations: number;
  avgTable: number | null;
}

export function headline(games: readonly StatsGame[], timeZone?: string): Headline {
  const c = countOutcomes(games);
  const people = new Set(games.flatMap((g) => g.players.filter((p) => !p.isBot).map((p) => p.id)));
  const assassinations = games.filter((g) => g.assassination).length;
  return {
    games: c.total,
    nights: gameNights(games, timeZone).length,
    players: people.size,
    goodWinRate: c.total ? c.good / c.total : null,
    evilWins: c.total - c.good,
    evilByQuests: c.evil_quests + c.evil_rejections,
    evilByMerlin: c.evil_merlin,
    assassinHits: c.evil_merlin,
    assassinations,
    avgTable: c.total ? games.reduce((s, g) => s + g.playerCount, 0) / c.total : null,
  };
}

// ─── Players ────────────────────────────────────────────────────────────────

export interface PlayerRow {
  id: string;
  name: string;
  isBot: boolean;
  games: number;
  wins: number;
  goodGames: number;
  goodWins: number;
  evilGames: number;
  evilWins: number;
  /** Games in each special role. */
  roles: Record<string, number>;
}

export function playerRows(games: readonly StatsGame[], names: Record<string, string>): PlayerRow[] {
  const rows = new Map<string, PlayerRow>();
  for (const g of games) {
    for (const p of g.players) {
      let r = rows.get(p.id);
      if (!r) {
        r = { id: p.id, name: names[p.id] ?? 'Player', isBot: p.isBot, games: 0, wins: 0, goodGames: 0, goodWins: 0, evilGames: 0, evilWins: 0, roles: {} };
        rows.set(p.id, r);
      }
      r.games += 1;
      if (p.won) r.wins += 1;
      if (p.team === 'good') {
        r.goodGames += 1;
        if (p.won) r.goodWins += 1;
      } else {
        r.evilGames += 1;
        if (p.won) r.evilWins += 1;
      }
      r.roles[p.role] = (r.roles[p.role] ?? 0) + 1;
    }
  }
  return [...rows.values()].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

/** Win rate of each role (the team's win, seen from that role). */
export function roleWinRates(games: readonly StatsGame[]): Array<{ role: string; team: 'good' | 'evil'; games: number; wins: number }> {
  const rows = new Map<string, { role: string; team: 'good' | 'evil'; games: number; wins: number }>();
  for (const g of games) {
    for (const p of g.players) {
      let r = rows.get(p.role);
      if (!r) {
        r = { role: p.role, team: p.team, games: 0, wins: 0 };
        rows.set(p.role, r);
      }
      r.games += 1;
      if (p.won) r.wins += 1;
    }
  }
  return [...rows.values()].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
}

export const ROLE_ORDER = ['merlin', 'percival', 'servant', 'assassin', 'morgana', 'mordred', 'oberon_standard', 'oberon_chaos', 'lunatic', 'brute', 'minion'];

export const ROLE_NAMES: Record<string, string> = {
  merlin: 'Merlin',
  percival: 'Percival',
  servant: 'Loyal Servant',
  assassin: 'Assassin',
  morgana: 'Morgana',
  mordred: 'Mordred',
  oberon_standard: 'Oberon',
  oberon_chaos: 'Chaos Oberon',
  lunatic: 'Lunatic',
  brute: 'Brute',
  minion: 'Minion',
};

// ─── Awards ─────────────────────────────────────────────────────────────────

export interface AwardLeader {
  id: string;
  name: string;
  isBot: boolean;
  /** 0..1 */
  value: number;
  /** What the value is out of, e.g. "4 of 5 games as Merlin". */
  detail: string;
  /** 1, 2, 3: players with the same rate out of the same count share a place, and the next one takes the next place. */
  rank: number;
}

export interface Award {
  id: string;
  title: string;
  blurb: string;
  leaders: AwardLeader[];
  /** The least to qualify, said plainly ("at least 2 games as Merlin"). */
  rule: string;
}

interface Tally {
  hit: number;
  of: number;
}

interface AwardSpec {
  id: string;
  title: string;
  blurb: string;
  rule: string;
  min: number;
  /** What one player-game adds. */
  add: (p: StatsPlayerGame, g: StatsGame) => Tally | null;
  detail: (t: Tally) => string;
}

const AWARDS: AwardSpec[] = [
  {
    id: 'merlin',
    title: 'Best Merlin',
    blurb: 'Won as Merlin: led good to three quests and stayed hidden from the assassin.',
    rule: 'at least 2 games as Merlin',
    min: 2,
    add: (p) => (p.role === 'merlin' ? { hit: p.won ? 1 : 0, of: 1 } : null),
    detail: (t) => `${t.hit} of ${t.of} games as Merlin`,
  },
  {
    id: 'assassin',
    title: 'Sharpest Assassin',
    blurb: 'Named the real Merlin when it came to the assassination.',
    rule: 'at least 2 assassinations',
    min: 2,
    add: (p, g) => (p.role === 'assassin' && g.assassination ? { hit: g.outcome === 'evil_merlin' ? 1 : 0, of: 1 } : null),
    detail: (t) => `${t.hit} of ${t.of} assassinations`,
  },
  {
    id: 'reader',
    title: 'Evil Detector',
    blurb: 'As a good player (not Merlin): rejected teams with evil on them, approved clean ones.',
    rule: 'at least 15 votes as a good player',
    min: 15,
    add: (p) => (p.readVotes ? { hit: p.readRight, of: p.readVotes } : null),
    detail: (t) => `${t.hit} of ${t.of} votes right`,
  },
  {
    id: 'trusted',
    title: 'Most Trusted',
    blurb: 'On the most quest teams, good or evil.',
    rule: 'at least 3 games',
    min: 3,
    add: (p, g) => (g.quests ? { hit: p.questTeams, of: g.quests } : null),
    detail: (t) => `on ${t.hit} of ${t.of} quests`,
  },
  {
    id: 'disguise',
    title: 'Master of Disguise',
    blurb: 'Evil, yet still voted onto quest teams.',
    rule: 'at least 3 games as evil',
    min: 3,
    add: (p, g) => (p.team === 'evil' && g.quests ? { hit: p.questTeams, of: g.quests } : null),
    detail: (t) => `on ${t.hit} of ${t.of} quests as evil`,
  },
  {
    id: 'saboteur',
    title: 'Saboteur',
    blurb: 'As evil on a quest, played the fail card.',
    rule: 'at least 3 quest cards as evil',
    min: 3,
    add: (p) => (p.team === 'evil' && p.questCards ? { hit: p.fails, of: p.questCards } : null),
    detail: (t) => `${t.hit} fails of ${t.of} cards`,
  },
  {
    id: 'quiz',
    title: 'Merlin Hunter',
    blurb: 'Guessed who Merlin was in the end-of-game quiz.',
    rule: 'at least 3 quiz guesses',
    min: 3,
    add: (p) => (p.quizGuesses ? { hit: p.quizRight, of: p.quizGuesses } : null),
    detail: (t) => `${t.hit} of ${t.of} guesses right`,
  },
  {
    id: 'winner',
    title: 'Top Winner',
    blurb: 'Won the most, on either side.',
    rule: 'at least 5 games',
    min: 5,
    add: (p) => ({ hit: p.won ? 1 : 0, of: 1 }),
    detail: (t) => `${t.hit} wins in ${t.of} games`,
  },
];

/** The minimum counts games for the game-based awards and the tally's size for the rest. */
const COUNTS_GAMES = new Set(['trusted', 'disguise']);

/** The Hall of fame is for regulars: at least this many counted games, all time. */
export const HALL_MIN_GAMES = 10;

/** How many of these games each player played. */
export function gamesPlayed(games: readonly StatsGame[]): Map<string, number> {
  const played = new Map<string, number>();
  for (const g of games) for (const p of g.players) played.set(p.id, (played.get(p.id) ?? 0) + 1);
  return played;
}

/**
 * `played`: each player's games of all time, whatever the view (gamesPlayed); only
 * players with HALL_MIN_GAMES of them may lead, and at the same rate out of the
 * same count, more games ranks higher. null: everyone, and no such tiebreak.
 */
export function awards(games: readonly StatsGame[], names: Record<string, string>, played: ReadonlyMap<string, number> | null = null, top = 3): Award[] {
  return AWARDS.map((spec) => {
    const tallies = new Map<string, Tally & { games: number; isBot: boolean }>();
    for (const g of games) {
      for (const p of g.players) {
        const add = spec.add(p, g);
        if (!add) continue;
        const t = tallies.get(p.id) ?? { hit: 0, of: 0, games: 0, isBot: p.isBot };
        t.hit += add.hit;
        t.of += add.of;
        t.games += 1;
        tallies.set(p.id, t);
      }
    }
    const leaders = [...tallies]
      .filter(([id, t]) => (!played || (played.get(id) ?? 0) >= HALL_MIN_GAMES) && t.of > 0 && (COUNTS_GAMES.has(spec.id) ? t.games : t.of) >= spec.min)
      .map(([id, t]) => ({ id, name: names[id] ?? 'Player', isBot: t.isBot, value: t.hit / t.of, detail: spec.detail(t), of: t.of, all: played?.get(id) ?? 0 }))
      .sort((a, b) => b.value - a.value || b.of - a.of || b.all - a.all || a.name.localeCompare(b.name));
    let rank = 0;
    const ranked = leaders.map((l, i) => {
      const prev = leaders[i - 1];
      if (!prev || prev.value !== l.value || prev.of !== l.of || prev.all !== l.all) rank += 1;
      const { of: _of, all: _all, ...rest } = l;
      return { ...rest, rank };
    });
    return { id: spec.id, title: spec.title, blurb: spec.blurb, rule: spec.rule, leaders: ranked.filter((l) => l.rank <= top) };
  });
}

// ─── Bots vs people ─────────────────────────────────────────────────────────

export interface SideRecord {
  seats: number;
  wins: number;
  goodSeats: number;
  goodWins: number;
  evilSeats: number;
  evilWins: number;
}

export function botsVsPeople(games: readonly StatsGame[]): { people: SideRecord; bots: SideRecord } {
  const blank = (): SideRecord => ({ seats: 0, wins: 0, goodSeats: 0, goodWins: 0, evilSeats: 0, evilWins: 0 });
  const out = { people: blank(), bots: blank() };
  for (const g of games) {
    for (const p of g.players) {
      const r = p.isBot ? out.bots : out.people;
      r.seats += 1;
      if (p.won) r.wins += 1;
      if (p.team === 'good') {
        r.goodSeats += 1;
        if (p.won) r.goodWins += 1;
      } else {
        r.evilSeats += 1;
        if (p.won) r.evilWins += 1;
      }
    }
  }
  return out;
}

export { OUTCOMES };
