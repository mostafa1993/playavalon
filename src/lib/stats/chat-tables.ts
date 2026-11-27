/**
 * The tables the stats chat queries: the counted finished games only (build.ts
 * `counted`), in a throwaway in-memory SQLite (sql-runner.ts). No email, no
 * account, no game still running; and, as in the game review, never who
 * played which quest card, only how many fails a quest had.
 */

import { counted, groupBy, optionLabels, outcomeOf, setupLabel, type RawStats } from './build';

export interface ChatTable {
  name: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
}

/** The tables, as the model is told about them. */
export const CHAT_SCHEMA = `players(player_id, name, is_bot)  -- is_bot 1 for the smart AI players (Parisa, Koorosh, Dariush, Mandana; Alice, Bob, Charlie, Diana before they were renamed)
games(game_id, ended_at, player_count, setup, options, winner, outcome, assassination, assassin_target_id)
  -- ended_at: ISO time, UTC. setup: the roles in play, e.g. 'Merlin & Assassin + Mordred'. options: comma-separated, e.g. 'Lady of the Lake, Merlin decoy'.
  -- winner: 'good' | 'evil'. outcome: 'good' (three quests won and the assassin missed), 'evil_quests' (three quests failed), 'evil_merlin' (the assassin found Merlin), 'evil_rejections' (five teams rejected in a row).
  -- assassination: 1 if the game reached the assassination; assassin_target_id: whom the assassin named.
seats(game_id, player_id, team, role, won)  -- one row per player per game. team 'good' | 'evil'; role: merlin, percival, servant, assassin, morgana, mordred, oberon_standard, oberon_chaos, minion, lunatic, brute; won 1/0
quests(game_id, quest_number, result, fail_count, team_size)  -- result 'success' | 'fail'
quest_members(game_id, quest_number, player_id)
proposals(proposal_id, game_id, quest_number, proposal_number, leader_id, status, team_size)  -- status 'approved' | 'rejected'
proposal_members(proposal_id, player_id)
votes(proposal_id, player_id, vote)  -- vote 'approve' | 'reject'
lady(game_id, quest_number, investigator_id, target_id, result)  -- Lady of the Lake: what the investigator saw ('good' | 'evil')
quiz(game_id, voter_id, guessed_id)  -- the end-of-game "who was Merlin?" quiz`;

export function buildChatTables(raw: RawStats): ChatTable[] {
  const keep = counted(raw);
  const games = raw.games.filter((g) => keep.has(g.id));
  const roomOf = new Map(games.map((g) => [g.id, g.room_id]));
  const rooms = new Set(games.map((g) => g.room_id));
  const configs = new Map(raw.rooms.map((r) => [r.id, r.role_config ?? {}]));
  const seats = raw.roles.filter((r) => rooms.has(r.room_id));
  const seatsByRoom = groupBy(seats, (s) => s.room_id);
  const inGames = new Set(seats.map((s) => s.player_id));
  const proposals = raw.proposals.filter((p) => keep.has(p.game_id) && (p.status === 'approved' || p.status === 'rejected'));
  const proposalIds = new Set(proposals.map((p) => p.id));
  const b = (v: boolean) => (v ? 1 : 0);

  return [
    {
      name: 'players',
      columns: ['player_id', 'name', 'is_bot'],
      rows: raw.players
        .filter((p) => inGames.has(p.id))
        .map((p) => [p.id, p.display_name || p.username || 'Player', b((p.username ?? '').startsWith('bot_'))]),
    },
    {
      name: 'games',
      columns: ['game_id', 'ended_at', 'player_count', 'setup', 'options', 'winner', 'outcome', 'assassination', 'assassin_target_id'],
      rows: games.map((g) => {
        const config = configs.get(g.room_id) ?? {};
        return [
          g.id,
          g.ended_at ?? g.created_at,
          g.player_count,
          setupLabel(config),
          optionLabels(config, !!g.lady_enabled).join(', '),
          g.winner,
          outcomeOf(g.winner!, g.win_reason),
          b(!!g.assassin_guess_id),
          g.assassin_guess_id,
        ];
      }),
    },
    {
      name: 'seats',
      columns: ['game_id', 'player_id', 'team', 'role', 'won'],
      rows: games.flatMap((g) =>
        (seatsByRoom.get(roomOf.get(g.id)!) ?? []).map((s) => {
          const team = s.role === 'evil' ? 'evil' : 'good';
          return [g.id, s.player_id, team, s.special_role ?? (team === 'evil' ? 'minion' : 'servant'), b(team === g.winner)];
        })
      ),
    },
    {
      name: 'quests',
      columns: ['game_id', 'quest_number', 'result', 'fail_count', 'team_size'],
      rows: games.flatMap((g) => (g.quest_results ?? []).map((q) => [g.id, q.quest, q.result, q.fail_count, q.team_member_ids?.length ?? null])),
    },
    {
      name: 'quest_members',
      columns: ['game_id', 'quest_number', 'player_id'],
      rows: games.flatMap((g) => (g.quest_results ?? []).flatMap((q) => (q.team_member_ids ?? []).map((id) => [g.id, q.quest, id]))),
    },
    {
      name: 'proposals',
      columns: ['proposal_id', 'game_id', 'quest_number', 'proposal_number', 'leader_id', 'status', 'team_size'],
      rows: proposals.map((p) => [p.id, p.game_id, p.quest_number, p.proposal_number, p.leader_id, p.status, p.team_member_ids?.length ?? 0]),
    },
    {
      name: 'proposal_members',
      columns: ['proposal_id', 'player_id'],
      rows: proposals.flatMap((p) => (p.team_member_ids ?? []).map((id) => [p.id, id])),
    },
    {
      name: 'votes',
      columns: ['proposal_id', 'player_id', 'vote'],
      rows: raw.votes.filter((v) => proposalIds.has(v.proposal_id)).map((v) => [v.proposal_id, v.player_id, v.vote]),
    },
    {
      name: 'lady',
      columns: ['game_id', 'quest_number', 'investigator_id', 'target_id', 'result'],
      rows: raw.lady.filter((l) => keep.has(l.game_id)).map((l) => [l.game_id, l.quest_number, l.investigator_id, l.target_id, l.result]),
    },
    {
      name: 'quiz',
      columns: ['game_id', 'voter_id', 'guessed_id'],
      rows: raw.quiz.filter((q) => keep.has(q.game_id) && q.suspected_player_id).map((q) => [q.game_id, q.voter_player_id, q.suspected_player_id]),
    },
  ];
}
