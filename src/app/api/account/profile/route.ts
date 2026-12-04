/**
 * API Route: POST /api/account/profile
 * The signed-in player changes their display name and/or username (which they
 * can log in with). Usernames stay unique; "bot_" is for the AI players.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createServiceClient } from '@/lib/supabase/server';
import { displayNameProblem, normalizeUsername, usernameProblem } from '@/lib/domain/account';
import { errors, handleError } from '@/lib/utils/errors';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return errors.unauthorized();

    const body = (await request.json().catch(() => null)) as {
      display_name?: unknown;
      username?: unknown;
    } | null;
    if (!body) return errors.invalidRequest('Expected a JSON body');

    const update: { display_name?: string; username?: string } = {};
    if (body.display_name !== undefined) {
      const name = typeof body.display_name === 'string' ? body.display_name.trim() : '';
      const problem = displayNameProblem(name);
      if (problem) return errors.invalidRequest(problem);
      update.display_name = name;
    }
    if (body.username !== undefined) {
      const username = typeof body.username === 'string' ? normalizeUsername(body.username) : '';
      const problem = usernameProblem(username);
      if (problem) return errors.invalidRequest(problem);
      update.username = username;
    }
    if (Object.keys(update).length === 0) return errors.invalidRequest('Nothing to change');

    const service = createServiceClient();
    const { data, error } = await service
      .from('players')
      .update(update)
      .eq('id', user.id)
      .select('username, display_name')
      .single();
    if (error) {
      // players.username is unique.
      if (error.code === '23505') {
        return NextResponse.json(
          { error: { code: 'USERNAME_TAKEN', message: 'That username is taken' } },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json({ data });
  } catch (error) {
    return handleError(error);
  }
}
