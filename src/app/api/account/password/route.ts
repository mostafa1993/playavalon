/**
 * API Route: POST /api/account/password
 * The signed-in player changes their password: they give the current one
 * (checked by signing in with it, which also renews this session) and the new.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createRouteClient, createServiceClient } from '@/lib/supabase/server';
import { passwordProblem } from '@/lib/domain/account';
import { errors, handleError } from '@/lib/utils/errors';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.email) return errors.unauthorized();

    const body = (await request.json().catch(() => null)) as {
      current_password?: unknown;
      new_password?: unknown;
    } | null;
    const current = typeof body?.current_password === 'string' ? body.current_password : '';
    const next = typeof body?.new_password === 'string' ? body.new_password : '';
    if (!current) return errors.invalidRequest('Enter your current password');
    const problem = passwordProblem(next);
    if (problem) return errors.invalidRequest(problem);
    if (next === current)
      return errors.invalidRequest('The new password is the same as the current one');

    const route = await createRouteClient();
    const { error: wrong } = await route.auth.signInWithPassword({
      email: user.email,
      password: current,
    });
    if (wrong) {
      return NextResponse.json(
        { error: { code: 'WRONG_PASSWORD', message: 'Your current password is not right' } },
        { status: 400 }
      );
    }

    const service = createServiceClient();
    const { error } = await service.auth.admin.updateUserById(user.id, { password: next });
    if (error) throw error;

    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return handleError(error);
  }
}
