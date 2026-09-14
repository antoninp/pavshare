/** The way in. */

import { useState } from 'react';
import type { Backend } from '../../storage/backend';
import type { HouseholdData } from '../../domain/types';
import { Banner, Button, Field, inputClass } from './primitives';

export default function LoginScreen({
  backend,
  data,
}: {
  backend: Backend;
  data: HouseholdData;
}) {
  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <header className="text-center">
        <img
          src="/login-house.jpg"
          alt=""
          width={1200}
          height={800}
          className="mx-auto w-full max-w-sm rounded-2xl border border-ink-200 shadow-sm"
        />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink-900">
          {data.settings.householdName || 'Bill Split'}
        </h1>
        <p className="mt-1 text-sm text-ink-500">Utility bills, split and settled.</p>
      </header>

      {backend.kind === 'demo' ? (
        <DemoLogin backend={backend} data={data} />
      ) : (
        <AccountLogin backend={backend} />
      )}
    </main>
  );
}

function DemoLogin({ backend, data }: { backend: Backend; data: HouseholdData }) {
  const [busy, setBusy] = useState(false);

  const choose = async (id: string) => {
    setBusy(true);
    try {
      await backend.signIn(id, '');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Banner tone="warn">
        <strong className="font-semibold">Demo mode.</strong> Everything is saved in this browser
        only — housemates cannot see it and it disappears if you clear your site data. Follow
        “Set up the free database” in the README to turn on real logins.
      </Banner>

      <div className="rounded-2xl border border-ink-200 bg-white p-4 shadow-sm">
        <p className="mb-3 text-xs font-medium text-ink-600">Sign in as…</p>
        <div className="space-y-2">
          <Button
            variant="primary"
            className="w-full"
            disabled={busy}
            onClick={() => void choose('admin')}
          >
            House admin (full access)
          </Button>
          <Button className="w-full" disabled={busy} onClick={() => void choose('manager')}>
            House manager (bills and payments)
          </Button>
          <Button className="w-full" disabled={busy} onClick={() => void choose('collector')}>
            Collector in B (their own bills)
          </Button>
          {data.rooms.map((room) => (
            <Button
              key={room.id}
              className="w-full"
              disabled={busy}
              onClick={() => void choose(room.id)}
            >
              {room.name}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function AccountLogin({ backend }: { backend: Backend }) {
  const [mode, setMode] = useState<'signIn' | 'register' | 'reset'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'signIn') {
        await backend.signIn(email, password);
      } else if (mode === 'register') {
        await backend.register(email, password, displayName);
      } else {
        await backend.sendPasswordReset(email);
        setNotice('Check your email for a link to set a new password.');
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-ink-200 bg-white p-5 shadow-sm">
      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {mode === 'register' && (
        <Field label="Your name">
          <input
            className={inputClass}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="name"
            required
          />
        </Field>
      )}

      <Field label="Email">
        <input
          className={inputClass}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
      </Field>

      {mode !== 'reset' && (
        <Field
          label="Password"
          hint={mode === 'register' ? 'At least 6 characters.' : undefined}
        >
          <input
            className={inputClass}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
            minLength={6}
          />
        </Field>
      )}

      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy
          ? 'Just a moment…'
          : mode === 'signIn'
            ? 'Sign in'
            : mode === 'register'
              ? 'Create account'
              : 'Send reset link'}
      </Button>

      <div className="flex justify-between text-xs">
        {mode === 'signIn' ? (
          <>
            <button type="button" className="text-ink-500 hover:text-ink-800" onClick={() => setMode('register')}>
              Create an account
            </button>
            <button type="button" className="text-ink-500 hover:text-ink-800" onClick={() => setMode('reset')}>
              Forgot password
            </button>
          </>
        ) : (
          <button type="button" className="text-ink-500 hover:text-ink-800" onClick={() => setMode('signIn')}>
            ← Back to sign in
          </button>
        )}
      </div>
    </form>
  );
}

export function friendlyAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password do not match. Try again, or reset your password.';
    case 'auth/email-already-in-use':
      return 'There is already an account with that email. Sign in instead.';
    case 'auth/weak-password':
      return 'Please choose a password of at least 6 characters.';
    case 'auth/invalid-email':
      return 'That does not look like an email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Could not reach the server. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Email sign-in is not switched on in the Firebase console yet. See the README.';
    default:
      return (error as Error)?.message ?? 'Something went wrong. Please try again.';
  }
}
