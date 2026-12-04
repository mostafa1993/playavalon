/**
 * API Route: POST /api/account/email
 * The signed-in player asks to change their email. They give their current
 * password (checked by signing in with it); the sign-in service then emails a
 * confirmation link to the new address, and the change takes effect when it
 * is clicked. Only the new address confirms: many old addresses were never
 * checked and can't receive mail. `redirect_to` is where the link lands; the
 * sign-in service only accepts this site's own addresses.
 */

import { NextResponse } from 'next/server';
import { getCurrentUser, createRouteClient } from '@/lib/supabase/server';
import { emailProblem, normalizeEmail } from '@/lib/domain/account';
import { errors, handleError } from '@/lib/utils/errors';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.email) return errors.unauthorized();

    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      current_password?: unknown;
      redirect_to?: unknown;
    } | null;
    const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
    const current = typeof body?.current_password === 'string' ? body.current_password : '';
    const redirectTo = typeof body?.redirect_to === 'string' ? body.redirect_to : undefined;

    const problem = emailProblem(email);
    if (problem) return errors.invalidRequest(problem);
    if (email === user.email.toLowerCase())
      return errors.invalidRequest('That is already your email');
    if (!current) return errors.invalidRequest('Enter your current password');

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

    const { error } = await route.auth.updateUser({ email }, { emailRedirectTo: redirectTo });
    if (error) {
      if (error.code === 'email_exists' || /already (been )?registered/i.test(error.message)) {
        return NextResponse.json(
          { error: { code: 'EMAIL_TAKEN', message: 'That email belongs to another account' } },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json({ data: { pending_email: email } });
  } catch (error) {
    return handleError(error);
  }
}
