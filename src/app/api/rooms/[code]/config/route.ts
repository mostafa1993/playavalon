/**
 * API Route: POST /api/rooms/[code]/config
 * The manager edits the room setup while the room is still in the lobby
 * (status === 'waiting'): the player count and the bot count, and in an Avalon
 * room the role configuration and the intro round too (a Usurper room's roles
 * follow from its player count). Re-validates the full setup against the
 * effective player count. More bots: the bot supervisor seats them. Fewer: the
 * newest bots lose their seats here, and their processes stop on their own.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { findRoomByCode, getRoomMembers } from '@/lib/supabase/rooms';
import { validateRoomCode } from '@/lib/domain/validation';
import { validateRoleConfig } from '@/lib/domain/role-config';
import { MIN_PLAYERS, MAX_PLAYERS } from '@/lib/utils/constants';
import { errors, handleError } from '@/lib/utils/errors';
import { isValidRoleConfig, pickRoleConfig, type RoleConfig } from '@/types/role-config';

interface RouteParams {
  params: Promise<{ code: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { code } = await params;

    const user = await getCurrentUser();
    if (!user) return errors.unauthorized();

    const codeValidation = validateRoomCode(code);
    if (!codeValidation.valid) {
      return NextResponse.json(
        { error: { code: 'INVALID_ROOM_CODE', message: codeValidation.error } },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      role_config?: unknown;
      expected_players?: unknown;
      intro_phase_enabled?: unknown;
      agent_count?: unknown;
    } | null;
    if (!body) {
      return errors.invalidRequest('Expected a JSON body');
    }

    const supabase = createServiceClient();

    const room = await findRoomByCode(supabase, code);
    if (!room) return errors.roomNotFound();

    if (room.manager_id !== user.id) return errors.notRoomManager();

    // The setup is editable only while the room waits: before Avalon's roles
    // are dealt, before a Usurper game starts.
    if (room.status !== 'waiting') {
      return room.game_type === 'avalon' ? errors.rolesAlreadyDistributed() : errors.alreadyStarted();
    }

    // Avalon's role setup: a field that's omitted keeps the current one. It is
    // validated together with the player count so a change to either stays
    // internally consistent (e.g. lowering player count can't leave a
    // now-invalid role config behind).
    let newConfig: RoleConfig | null = null;
    if (room.game_type === 'avalon') {
      if (body.role_config !== undefined && !isValidRoleConfig(body.role_config)) {
        return errors.invalidRequest(
          'role_config must be a role setup with merlin set to true or false'
        );
      }
      newConfig = body.role_config !== undefined ? pickRoleConfig(body.role_config) : room.role_config;
    }

    // Who sits in the room now; the newest bots are the first to leave.
    const seats = await getRoomMembers(supabase, room.id);
    const bots = seats.filter((s) => s.is_bot).sort((a, b) => b.joined_at.localeCompare(a.joined_at));
    const people = seats.length - bots.length;

    let newAgents = room.agent_count;
    if (body.agent_count !== undefined) {
      const n = body.agent_count;
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) {
        return errors.invalidRequest('agent_count must be a whole number of 0 or more');
      }
      newAgents = n;
    }
    const leaving = bots.slice(0, Math.max(0, bots.length - newAgents));

    let newExpected = room.expected_players;
    if (body.expected_players !== undefined) {
      const n = body.expected_players;
      if (typeof n !== 'number' || !Number.isInteger(n)) {
        return errors.invalidRequest('expected_players must be a whole number');
      }
      if (n < MIN_PLAYERS || n > MAX_PLAYERS) {
        return errors.invalidRequest(`expected_players must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}`);
      }
      // Decrease is only allowed down to the number of people currently seated
      // (humans + bots). Increase is always fine up to MAX_PLAYERS. If someone
      // leaves, the floor drops and a further decrease becomes possible.
      const seated = seats.length - leaving.length;
      if (n < seated) {
        return errors.invalidRequest(
          `Cannot reduce below the ${seated} player(s) already in the room. Ask someone to leave first.`
        );
      }
      newExpected = n;
    }

    // Bots fill empty seats: at least one seat stays for a person, and every
    // bot needs a seat beside the people already here.
    if (newAgents >= newExpected) {
      return errors.invalidRequest(`At most ${newExpected - 1} bot(s) with ${newExpected} players: at least one seat is for a person`);
    }
    if (people + newAgents > newExpected) {
      return errors.invalidRequest(
        `Only ${newExpected - people} seat(s) are free for bots: ${people} ${people === 1 ? 'person is' : 'people are'} already in the room`
      );
    }

    let avalonSetup: { role_config: RoleConfig; lady_of_lake_enabled: boolean; intro_phase_enabled: boolean } | null = null;
    if (newConfig) {
      // Re-validate the role config against the effective player count.
      const configValidation = validateRoleConfig(newConfig, newExpected);
      if (!configValidation.valid) {
        return NextResponse.json(
          { error: { code: 'INVALID_ROLE_CONFIG', message: configValidation.errors.join('; ') } },
          { status: 400 }
        );
      }
      avalonSetup = {
        role_config: newConfig,
        lady_of_lake_enabled: newConfig.ladyOfLake || false,
        intro_phase_enabled:
          body.intro_phase_enabled !== undefined
            ? body.intro_phase_enabled === true
            : room.intro_phase_enabled,
      };
    }

    // Only while the room still waits: a save racing role distribution (or a
    // Usurper game's start) must not change the setup after the roles were dealt.
    const { data: updated, error: updateErr } = await supabase
      .from('rooms')
      .update({ ...avalonSetup, expected_players: newExpected, agent_count: newAgents })
      .eq('id', room.id)
      .eq('status', 'waiting')
      .select('id');
    if (updateErr) throw updateErr;
    if (!updated || updated.length === 0) return errors.roomNotWaiting();

    if (leaving.length > 0) {
      const { error: leaveErr } = await supabase
        .from('room_players')
        .delete()
        .eq('room_id', room.id)
        .eq('is_bot', true)
        .in('player_id', leaving.map((b) => b.player_id));
      if (leaveErr) throw leaveErr;
    }

    return NextResponse.json({
      data: {
        expected_players: newExpected,
        agent_count: newAgents,
        ...(avalonSetup && {
          role_config: pickRoleConfig(avalonSetup.role_config),
          intro_phase_enabled: avalonSetup.intro_phase_enabled,
        }),
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
