'use client';

/**
 * Account: the signed-in player changes their display name, username,
 * password and email. A new email takes effect once the link sent to it is
 * clicked; the link lands back here with ?email=confirmed.
 */

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, KeyRound, Mail, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { MAX_DISPLAY_NAME_LENGTH, MIN_PASSWORD_LENGTH } from '@/lib/domain/account';

type Status =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; message: string }
  | { kind: 'error'; message: string };

async function post(url: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return null;
  const data = await res.json().catch(() => null);
  return data?.error?.message ?? 'Something went wrong. Please try again.';
}

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-avalon-dark-border/40 bg-avalon-navy/60 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-semibold text-avalon-text">
        <span className="text-avalon-gold">{icon}</span> {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function StatusLine({ status }: { status: Status }) {
  if (status.kind === 'saved') {
    return (
      <p className="flex items-center gap-1.5 text-sm text-good-light" role="status">
        <Check size={14} aria-hidden /> {status.message}
      </p>
    );
  }
  if (status.kind === 'error') {
    return (
      <p className="text-sm text-evil-light" role="alert">
        {status.message}
      </p>
    );
  }
  return null;
}

export default function AccountPage() {
  const { user, profile, loading, refresh } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [profileStatus, setProfileStatus] = useState<Status>({ kind: 'idle' });

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<Status>({ kind: 'idle' });

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailStatus, setEmailStatus] = useState<Status>({ kind: 'idle' });

  // Back from the confirmation link: say so, and tidy the address bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('email') === 'confirmed') {
      setEmailStatus({ kind: 'saved', message: 'Your new email is confirmed' });
      window.history.replaceState(null, '', '/account');
    }
  }, []);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name);
      setUsername(profile.username);
    }
  }, [profile]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-avalon-text-muted">Loading...</p>
      </div>
    );
  }
  if (!user || !profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4">
        <p className="text-avalon-text-muted">Log in to see your account.</p>
        <Link href="/login" className="text-avalon-gold hover:underline">
          Log in
        </Link>
      </div>
    );
  }

  const profileChanged =
    displayName.trim() !== profile.display_name ||
    username.trim().toLowerCase() !== profile.username;

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileStatus({ kind: 'saving' });
    const change: { display_name?: string; username?: string } = {};
    if (displayName.trim() !== profile.display_name) change.display_name = displayName;
    if (username.trim().toLowerCase() !== profile.username) change.username = username;
    const error = await post('/api/account/profile', change);
    if (error) return setProfileStatus({ kind: 'error', message: error });
    await refresh();
    setProfileStatus({ kind: 'saved', message: 'Saved' });
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (next !== confirm)
      return setPasswordStatus({ kind: 'error', message: 'The new passwords do not match' });
    setPasswordStatus({ kind: 'saving' });
    const error = await post('/api/account/password', {
      current_password: current,
      new_password: next,
    });
    if (error) return setPasswordStatus({ kind: 'error', message: error });
    setCurrent('');
    setNext('');
    setConfirm('');
    setPasswordStatus({ kind: 'saved', message: 'Password changed' });
  };

  const saveEmail = async (e: FormEvent) => {
    e.preventDefault();
    setEmailStatus({ kind: 'saving' });
    const error = await post('/api/account/email', {
      email: newEmail,
      current_password: emailPassword,
      redirect_to: `${window.location.origin}/account?email=confirmed`,
    });
    if (error) return setEmailStatus({ kind: 'error', message: error });
    setNewEmail('');
    setEmailPassword('');
    await refresh();
    setEmailStatus({ kind: 'saved', message: 'Link sent' });
  };

  return (
    <div className="min-h-screen bg-avalon-midnight pb-16">
      <header className="sticky top-0 z-30 border-b border-avalon-dark-border/30 bg-avalon-midnight/90 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-sm text-avalon-text-muted hover:text-avalon-gold"
          >
            <ArrowLeft size={16} aria-hidden /> Home
          </Link>
          <h1 className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-avalon-gold">
            <UserRound size={20} aria-hidden /> ACCOUNT
          </h1>
          <span className="w-14" aria-hidden />
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-6 px-4 pt-8">
        <Section icon={<UserRound size={18} aria-hidden />} title="Profile">
          <form onSubmit={saveProfile} className="space-y-4">
            <Input
              label="Display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              helperText="What other players see at the table and in the stats."
              required
              fullWidth
            />
            <Input
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              helperText="You can log in with it. 3-20 letters, numbers or _."
              required
              fullWidth
            />
            <div className="flex items-center gap-3">
              <Button
                type="submit"
                variant="primary"
                isLoading={profileStatus.kind === 'saving'}
                disabled={!profileChanged}
              >
                Save
              </Button>
              <StatusLine status={profileStatus} />
            </div>
          </form>
        </Section>

        <Section icon={<KeyRound size={18} aria-hidden />} title="Password">
          <form onSubmit={savePassword} className="space-y-4">
            <Input
              label="Current password"
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              required
              fullWidth
            />
            <Input
              label="New password"
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              helperText={`At least ${MIN_PASSWORD_LENGTH} characters.`}
              required
              fullWidth
            />
            <Input
              label="Repeat the new password"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
              fullWidth
            />
            <div className="flex items-center gap-3">
              <Button
                type="submit"
                variant="primary"
                isLoading={passwordStatus.kind === 'saving'}
                disabled={!current || !next || !confirm}
              >
                Change password
              </Button>
              <StatusLine status={passwordStatus} />
            </div>
          </form>
        </Section>

        <Section icon={<Mail size={18} aria-hidden />} title="Email">
          <p className="text-sm text-avalon-text">{user.email}</p>
          <p className="mt-1 text-xs text-avalon-text-muted">
            Used to reset your password, so it should be a real address you can open.
          </p>
          {user.pending_email && (
            <p className="mt-3 rounded-lg border border-avalon-gold/30 bg-avalon-gold/10 px-3 py-2 text-sm text-avalon-text">
              We sent a confirmation link to{' '}
              <span className="text-avalon-gold">{user.pending_email}</span>. Click it to finish the
              change (check spam too).
            </p>
          )}
          <form onSubmit={saveEmail} className="mt-4 space-y-4">
            <Input
              label="New email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              autoComplete="email"
              required
              fullWidth
            />
            <Input
              label="Current password"
              type="password"
              value={emailPassword}
              onChange={(e) => setEmailPassword(e.target.value)}
              autoComplete="current-password"
              required
              fullWidth
            />
            <div className="flex items-center gap-3">
              <Button
                type="submit"
                variant="primary"
                isLoading={emailStatus.kind === 'saving'}
                disabled={!newEmail || !emailPassword}
              >
                Send confirmation link
              </Button>
              <StatusLine status={emailStatus} />
            </div>
          </form>
        </Section>
      </main>
    </div>
  );
}
