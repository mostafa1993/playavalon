/**
 * Two accounts of one person, counted as one player in the stats (the
 * dashboard and its chat): every row of the second account is read as the
 * first's. The accounts themselves stay as they are.
 */

import type { RawStats } from './build';

/** second account → main account (the one still in use). */
export const SAME_PLAYER: Record<string, string> = {
  '7b280d9b-7404-4037-8b43-d4e28159a3e6': 'de2f4646-26a0-406c-a777-d81af3ee0127', // fardin63 → amirfardin
};

export function mergeSamePlayers(raw: RawStats, same: Record<string, string> = SAME_PLAYER): RawStats {
  const id = (v: string) => same[v] ?? v;
  const maybe = (v: string | null) => (v === null ? null : id(v));
  const ids = (v: string[] | null | undefined) => v?.map(id);
  return {
    ...raw,
    games: raw.games.map((g) => ({
      ...g,
      assassin_guess_id: maybe(g.assassin_guess_id),
      quest_results: g.quest_results?.map((q) => ({ ...q, team_member_ids: ids(q.team_member_ids) })) ?? null,
    })),
    roles: raw.roles.map((r) => ({ ...r, player_id: id(r.player_id) })),
    players: raw.players.filter((p) => !(p.id in same)),
    proposals: raw.proposals.map((p) => ({ ...p, leader_id: id(p.leader_id), team_member_ids: ids(p.team_member_ids) ?? null })),
    votes: raw.votes.map((v) => ({ ...v, player_id: id(v.player_id) })),
    questActions: raw.questActions.map((a) => ({ ...a, player_id: id(a.player_id) })),
    quiz: raw.quiz.map((q) => ({ ...q, voter_player_id: id(q.voter_player_id), suspected_player_id: maybe(q.suspected_player_id) })),
    lady: raw.lady.map((l) => ({ ...l, investigator_id: id(l.investigator_id), target_id: id(l.target_id) })),
  };
}
