/**
 * Two accounts of one person, counted as one player in the stats (the
 * dashboard and its chat): every row of the second account is read as the
 * first's. The accounts themselves stay as they are.
 */

import type { RawStats } from './build';

/** second account → main account (the one still in use). */
export const SAME_PLAYER: Record<string, string> = {
  '7b280d9b-7404-4037-8b43-d4e28159a3e6': 'de2f4646-26a0-406c-a777-d81af3ee0127', // fardin63 → amirfardin
  '812b3ef3-aa85-4a95-99e8-b9e9571fe4ca': 'e74d0d19-6b7c-4aa9-a8ea-a8853a3f11b1', // nilou → niloublue
  '024195c3-0446-4ab6-9fed-2e03026ef463': '0ab31244-b136-42a0-bae3-06a59cdea2ca', // alireza1 → alireza
  '7700eb46-dcb5-48e7-95d7-4f2cb9dc5fe5': '0ab31244-b136-42a0-bae3-06a59cdea2ca', // alireza100 → alireza
  '7b02560a-fa02-4d26-9286-785cd4f3cc4c': 'd69d974c-e8bc-41b6-8ab1-3632fb910bb2', // ali (Hajjj Aliii) → mosi (Haj Ali)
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
