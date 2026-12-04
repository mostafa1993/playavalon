/**
 * Unit tests for the Account page's routes and rules, with the database and
 * sign-in stubbed: a player renames themselves, takes a free username (never
 * "bot_"), and changes their password only with the current one.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { displayNameProblem, normalizeUsername, passwordProblem, usernameProblem } from '@/lib/domain/account';

const db = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  update: vi.fn(),
  updateResult: vi.fn(),
  signIn: vi.fn(),
  setPassword: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  getCurrentUser: db.getCurrentUser,
  createRouteClient: async () => ({ auth: { signInWithPassword: db.signIn } }),
  createServiceClient: () => ({
    from: () => ({
      update: (values: unknown) => {
        db.update(values);
        const chain = { eq: () => chain, select: () => chain, single: async () => db.updateResult() };
        return chain;
      },
    }),
    auth: { admin: { updateUserById: db.setPassword } },
  }),
}));

import { POST as saveProfile } from '@/app/api/account/profile/route';
import { POST as savePassword } from '@/app/api/account/password/route';

const call = async (route: (r: Request) => Promise<Response>, body: unknown) => {
  const res = await route(new Request('http://test/api/account', { method: 'POST', body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};

describe('the account rules', () => {
  it('usernames: 3-20 letters, numbers or _, stored lowercase, never "bot_"', () => {
    expect(normalizeUsername('  Sara_K ')).toBe('sara_k');
    expect(usernameProblem('sara_k')).toBeNull();
    expect(usernameProblem('sa')).not.toBeNull();
    expect(usernameProblem('sara k')).not.toBeNull();
    expect(usernameProblem('bot_sara')).toContain('AI players');
  });

  it('display names: 1-30 characters; passwords: 8 or more', () => {
    expect(displayNameProblem('Sara')).toBeNull();
    expect(displayNameProblem('')).not.toBeNull();
    expect(displayNameProblem('x'.repeat(31))).not.toBeNull();
    expect(passwordProblem('1234567')).not.toBeNull();
    expect(passwordProblem('12345678')).toBeNull();
  });
});

describe('POST /api/account/profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.getCurrentUser.mockResolvedValue({ id: 'p1', email: 'sara@example.com' });
    db.updateResult.mockResolvedValue({ data: { username: 'sara_k', display_name: 'Sara' }, error: null });
  });

  it('saves a new display name and username', async () => {
    const res = await call(saveProfile, { display_name: ' Sara ', username: 'Sara_K' });
    expect(res.status).toBe(200);
    expect(db.update).toHaveBeenCalledWith({ display_name: 'Sara', username: 'sara_k' });
  });

  it('refuses a taken username, a "bot_" one, and an empty change', async () => {
    db.updateResult.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key' } });
    const taken = await call(saveProfile, { username: 'milad' });
    expect(taken.status).toBe(409);
    expect(taken.body.error.message).toBe('That username is taken');

    expect((await call(saveProfile, { username: 'bot_sara' })).status).toBe(400);
    expect((await call(saveProfile, {})).status).toBe(400);
  });

  it('needs a signed-in player', async () => {
    db.getCurrentUser.mockResolvedValue(null);
    expect((await call(saveProfile, { display_name: 'Sara' })).status).toBe(401);
    expect(db.update).not.toHaveBeenCalled();
  });
});

describe('POST /api/account/password', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.getCurrentUser.mockResolvedValue({ id: 'p1', email: 'sara@example.com' });
    db.signIn.mockResolvedValue({ error: null });
    db.setPassword.mockResolvedValue({ error: null });
  });

  it('changes the password when the current one is right', async () => {
    const res = await call(savePassword, { current_password: 'old-secret', new_password: 'new-secret' });
    expect(res.status).toBe(200);
    expect(db.signIn).toHaveBeenCalledWith({ email: 'sara@example.com', password: 'old-secret' });
    expect(db.setPassword).toHaveBeenCalledWith('p1', { password: 'new-secret' });
  });

  it('keeps the password when the current one is wrong', async () => {
    db.signIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    const res = await call(savePassword, { current_password: 'guess', new_password: 'new-secret' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Your current password is not right');
    expect(db.setPassword).not.toHaveBeenCalled();
  });

  it('refuses a short or unchanged new password', async () => {
    expect((await call(savePassword, { current_password: 'old-secret', new_password: 'short' })).status).toBe(400);
    expect((await call(savePassword, { current_password: 'old-secret', new_password: 'old-secret' })).status).toBe(400);
    expect(db.signIn).not.toHaveBeenCalled();
  });
});
