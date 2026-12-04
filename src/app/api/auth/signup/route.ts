import { NextResponse } from 'next/server';
import { createServiceClient, createRouteClient } from '@/lib/supabase/server';
import {
  displayNameProblem,
  normalizeUsername,
  passwordProblem,
  usernameProblem,
} from '@/lib/domain/account';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SignupBody {
  username: string;
  email: string;
  password: string;
  displayName: string;
}

export async function POST(request: Request) {
  let body: SignupBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const username = normalizeUsername(body.username ?? '');
  const email = (body.email ?? '').trim().toLowerCase();
  const password = body.password ?? '';
  const displayName = (body.displayName ?? '').trim();

  const usernameError = usernameProblem(username);
  if (usernameError) {
    return NextResponse.json({ error: usernameError }, { status: 400 });
  }
  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
  }
  const passwordError = passwordProblem(password);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }
  const displayNameError = displayNameProblem(displayName);
  if (displayNameError) {
    return NextResponse.json({ error: displayNameError }, { status: 400 });
  }

  const service = createServiceClient();

  const { data: existing, error: existingError } = await service
    .from('players')
    .select('id')
    .eq('username', username)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json({ error: 'Database error' }, { status: 500 });
  }
  if (existing) {
    return NextResponse.json({ error: 'Username already taken' }, { status: 409 });
  }

  const { data: created, error: createError } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username, display_name: displayName },
  });

  if (createError || !created.user) {
    const message = createError?.message ?? 'Failed to create user';
    const status = message.toLowerCase().includes('already') ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }

  const { error: profileError } = await service.from('players').insert({
    id: created.user.id,
    username,
    display_name: displayName,
  });

  if (profileError) {
    await service.auth.admin.deleteUser(created.user.id);
    return NextResponse.json(
      { error: 'Failed to create profile; please try again' },
      { status: 500 }
    );
  }

  // Email is auto-confirmed — sign the user in so signup feels seamless.
  const route = await createRouteClient();
  const { error: signInError } = await route.auth.signInWithPassword({ email, password });

  if (signInError) {
    return NextResponse.json(
      { ok: true, userId: created.user.id, autoLoginFailed: true },
      { status: 201 }
    );
  }

  return NextResponse.json({ ok: true, userId: created.user.id });
}
