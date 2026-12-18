/**
 * The Assassin's consultation with the evil team (migration 035): database
 * reads and writes. The rules are in src/lib/domain/assassin-consult.ts.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { AssassinConsultMode, Game } from '@/types/game';
import {
  consultCast,
  consultRecord,
  type ConsultCast,
  type ConsultRecord,
} from '@/lib/domain/assassin-consult';

export interface PollVote {
  voter_id: string;
  suspect_id: string;
}

/** The answers given to the Assassin's poll. */
export async function getPollVotes(client: SupabaseClient, gameId: string): Promise<PollVote[]> {
  const { data, error } = await client
    .from('assassin_poll_votes')
    .select('voter_id, suspect_id')
    .eq('game_id', gameId);
  if (error) throw error;
  return (data || []) as PollVote[];
}

/**
 * Who is who and where the consultation stands; null in a game with no
 * Assassin. `roles` can be passed when the caller has read them already.
 */
export async function loadConsult(
  client: SupabaseClient,
  game: Game,
  roles?: ReadonlyArray<{ player_id: string; role: string; special_role: string | null }>
): Promise<{ cast: ConsultCast; record: ConsultRecord } | null> {
  let dealt = roles;
  if (!dealt) {
    const { data, error } = await client
      .from('player_roles')
      .select('player_id, role, special_role')
      .eq('room_id', game.room_id);
    if (error) throw error;
    dealt = data || [];
  }
  const cast = consultCast(dealt, game.seating_order);
  if (!cast) return null;
  const votes = game.assassin_consult_mode === 'poll' ? await getPollVotes(client, game.id) : [];
  return { cast, record: consultRecord(game, votes) };
}

/**
 * The Assassin's choice, written only while none is made and the game is in
 * the assassin phase. False: another request chose first, or the game moved on.
 */
export async function chooseConsultMode(
  client: SupabaseClient,
  gameId: string,
  mode: AssassinConsultMode,
  startedAt: string
): Promise<boolean> {
  const { data, error } = await client
    .from('games')
    .update({ assassin_consult_mode: mode, assassin_consult_started_at: startedAt })
    .eq('id', gameId)
    .eq('phase', 'assassin')
    .is('assassin_consult_mode', null)
    .select('id');
  if (error) throw error;
  return (data || []).length > 0;
}

/**
 * The teammate picked for the talk, written only while none is picked. False:
 * another request picked first, or the game moved on.
 */
export async function pickConsultPartner(
  client: SupabaseClient,
  gameId: string,
  partnerId: string,
  pickedAt: string
): Promise<boolean> {
  const { data, error } = await client
    .from('games')
    .update({ assassin_consult_partner_id: partnerId, assassin_consult_partner_at: pickedAt })
    .eq('id', gameId)
    .eq('phase', 'assassin')
    .eq('assassin_consult_mode', 'talk')
    .is('assassin_consult_partner_id', null)
    .select('id');
  if (error) throw error;
  return (data || []).length > 0;
}

/** A teammate's answer to the poll. False: they had answered already. */
export async function insertPollVote(
  client: SupabaseClient,
  vote: { game_id: string; voter_id: string; suspect_id: string }
): Promise<boolean> {
  const { error } = await client.from('assassin_poll_votes').insert(vote);
  if (!error) return true;
  if (error.code === '23505') return false; // the primary key: one answer per teammate
  throw error;
}
