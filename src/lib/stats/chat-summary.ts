/**
 * The dashboard's numbers as text, for the stats chat's instructions: what
 * most questions need, so most answers need no query.
 */

import { awards, countOutcomes, headline, outcomesBy, playerRows, roleWinRates, ROLE_NAMES } from './aggregate';
import type { StatsPayload } from './types';

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '-');

export function summaryText(stats: StatsPayload): string {
  const { games, names } = stats;
  const h = headline(games, 'UTC');
  const c = countOutcomes(games);
  const lines: string[] = [];
  lines.push(
    `All finished games: ${h.games} over ${h.nights} game nights, ${h.players} people. ` +
      `Good won ${c.good} (${pct(c.good, c.total)}); evil won ${c.evil_quests} by failing three quests, ` +
      `${c.evil_merlin} by finding Merlin, ${c.evil_rejections} by five rejected teams. ` +
      `The assassin found Merlin in ${h.assassinHits} of ${h.assassinations} assassinations.`
  );
  if (games.length) lines.push(`First game ${games[0]!.endedAt.slice(0, 10)}, last ${games[games.length - 1]!.endedAt.slice(0, 10)}.`);

  const outcomeLine = (key: string, o: ReturnType<typeof countOutcomes>) =>
    `- ${key}: ${o.total} games; good ${o.good}, evil by quests ${o.evil_quests}, evil by Merlin ${o.evil_merlin}, evil by rejections ${o.evil_rejections}`;
  lines.push('By setup:', ...outcomesBy(games, (g) => [g.setup]).map((r) => outcomeLine(r.key, r.counts)));
  lines.push('By players at the table:', ...outcomesBy(games, (g) => [String(g.playerCount)], 'key').map((r) => outcomeLine(`${r.key} players`, r.counts)));

  lines.push('Players (games; wins; as good won/played; as evil won/played; roles):');
  for (const p of playerRows(games, names)) {
    const roles = Object.entries(p.roles)
      .map(([r, n]) => `${ROLE_NAMES[r] ?? r} ${n}`)
      .join(', ');
    lines.push(`- ${p.name}${p.isBot ? ' (AI)' : ''}: ${p.games}; ${p.wins}; good ${p.goodWins}/${p.goodGames}; evil ${p.evilWins}/${p.evilGames}; ${roles}`);
  }
  lines.push('Win rate by role:', ...roleWinRates(games).map((r) => `- ${ROLE_NAMES[r.role] ?? r.role}: ${r.wins}/${r.games}`));
  lines.push('Awards (top 3; value, detail):');
  for (const a of awards(games, names)) {
    lines.push(`- ${a.title} (${a.rule}): ${a.leaders.map((l) => `${l.name} ${Math.round(l.value * 100)}% (${l.detail})`).join('; ') || 'nobody qualifies yet'}`);
  }
  return lines.join('\n');
}
