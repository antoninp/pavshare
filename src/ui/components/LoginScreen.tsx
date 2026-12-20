/** The way in. */

import { useState } from 'react';
import { localDateOf } from '../../domain/dates';
import { isLocal, type Backend, type LocalBackend } from '../../storage/backend';
import { readSnapshotFile } from '../../storage/snapshot';
import type { HouseholdData } from '../../domain/types';
import { siteName } from '../siteName';
import { publicFile } from '../publicFile';
import { pendingInvite } from '../pendingInvite';
import { SOURCE_CODE_URL } from '../../about';
import { ChevronLeftIcon } from './icons';
import { Banner, Button, Field, formatDate, inputClass } from './primitives';

export default function LoginScreen({
  backend,
  data,
}: {
  backend: Backend;
  data: HouseholdData;
}) {
  return (
    <main
      className="on-night min-h-full bg-night text-wall lg:flex lg:items-center"
      style={{ paddingTop: 'var(--sat)', paddingBottom: 'var(--sab)' }}
    >
      <div className="mx-auto grid w-full max-w-md gap-6 px-4 pb-10 pt-4 lg:max-w-5xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-14 lg:px-8 lg:pt-16">
        <header>
          <img
            src={publicFile('login-picture.jpg')}
            alt=""
            width={1200}
            height={800}
            className="-mx-4 block w-[calc(100%+2rem)] max-w-none lg:mx-0 lg:w-full"
          />
          <h1 className="mt-2 text-[32px] font-bold leading-[1.1] tracking-tight text-wall lg:text-5xl">
            {data.settings.householdName || siteName()}
          </h1>
          <p className="mt-2 text-base text-glass">Utility bills, split and settled.</p>
        </header>

        {backend.kind === 'sandbox' && isLocal(backend) ? (
          <SandboxLogin backend={backend} data={data} />
        ) : backend.kind === 'demo' ? (
          <DemoLogin backend={backend} data={data} />
        ) : (
          <AccountLogin backend={backend} />
        )}
      </div>
    </main>
  );
}

function SandboxLogin({ backend, data }: { backend: LocalBackend; data: HouseholdData }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const info = backend.snapshotInfo();

  const load = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setLoading(true);
    try {
      await backend.loadSnapshot(await readSnapshotFile(file), file.name);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const choose = async (id: string) => {
    setBusy(true);
    try {
      await backend.signIn(id, '');
    } finally {
      setBusy(false);
    }
  };

  const loader = (label: string, primary: boolean) => (
    <label
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition sm:min-h-9 ${
        primary
          ? 'w-full bg-ink-900 text-white hover:bg-ink-800'
          : 'text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline'
      }`}
    >
      {loading ? 'Loading the copy…' : label}
      <input
        type="file"
        accept="application/zip,.zip,application/json,.json"
        className="sr-only"
        disabled={loading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          void load(file);
        }}
      />
    </label>
  );

  const rank = { admin: 0, manager: 1, room: 2 } as const;
  const people = [...data.users].sort(
    (a, b) => rank[a.role] - rank[b.role] || (a.displayName || a.email).localeCompare(b.displayName || b.email),
  );
  const roleName = { admin: 'admin', manager: 'manager', room: 'housemate' } as const;

  return (
    <div className="space-y-5 rounded-3xl bg-white p-5 text-ink-900 sm:p-6">
      <Banner tone="info">
        <strong className="font-semibold">Sandbox.</strong> A copy of the live data, kept in this
        browser only. Nothing you do here reaches the live app or your housemates.
        {info && (
          <span className="mt-1 block text-xs text-ink-500">
            Loaded {formatDate(localDateOf(info.loadedAt))} from {info.fileName}.
          </span>
        )}
      </Banner>

      {error && <Banner tone="error">{error}</Banner>}

      {!info ? (
        <div>
          <h2 className="text-lg font-semibold">Load a copy of the live data</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-600">
            <li>
              Choose a nightly backup zip from Google Drive, “Pavshare backups”. Or, on the live
              app, open Settings and choose Download a copy.
            </li>
            <li>Load that file here, as it is.</li>
          </ol>
          <div className="mt-4">{loader('Load a copy', true)}</div>
        </div>
      ) : (
        <div>
          <h2 className="text-lg font-semibold">Sign in as</h2>
          <div className="mt-3 space-y-2">
            {people.map((user) => (
              <Button
                key={user.uid}
                className="w-full justify-between"
                disabled={busy}
                onClick={() => void choose(user.uid)}
              >
                <span className="truncate">{user.displayName || user.email}</span>
                <span className="shrink-0 text-xs font-medium text-ink-500">{roleName[user.role]}</span>
              </Button>
            ))}
          </div>
          {data.rooms.length > 0 && (
            <>
              <p className="mb-2 mt-5 text-[13px] font-medium text-ink-500">A room, as its housemate</p>
              <div className="grid grid-cols-2 gap-2">
                {data.rooms.map((room) => (
                  <Button key={room.id} className="w-full" disabled={busy} onClick={() => void choose(room.id)}>
                    {room.name}
                  </Button>
                ))}
              </div>
            </>
          )}
          <div className="mt-4 text-center">{loader('Load a newer copy', false)}</div>
        </div>
      )}
    </div>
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
    <div className="space-y-5 rounded-3xl bg-white p-5 text-ink-900 sm:p-6">
      <Banner tone="warn">
        <strong className="font-semibold">Demo mode.</strong> A made-up household, saved in this
        browser only: nothing you do here reaches anyone. To run one for your own house, see{' '}
        <a className="font-semibold underline" href={`${SOURCE_CODE_URL}#run-your-households-own-copy`}>
          Run your household’s own copy
        </a>
        .
      </Banner>

      <div>
        <h2 className="text-lg font-semibold">Sign in as</h2>
        <div className="mt-3 space-y-2">
          <Button
            variant="primary"
            className="w-full"
            disabled={busy}
            onClick={() => void choose('admin')}
          >
            House admin (full access)
          </Button>
          <Button className="w-full" disabled={busy} onClick={() => void choose('manager')}>
            Priya, manager in A
          </Button>
          <Button className="w-full" disabled={busy} onClick={() => void choose('kai')}>
            Kai, manager in B
          </Button>
        </div>
        <p className="mb-2 mt-5 text-[13px] font-medium text-ink-500">A housemate</p>
        <div className="grid grid-cols-2 gap-2">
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
  const [invited] = useState(() => pendingInvite() !== null);
  const [mode, setMode] = useState<'signIn' | 'register' | 'reset'>(invited ? 'register' : 'signIn');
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
    <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white p-5 text-ink-900 sm:p-6">
      <h2 className="text-xl font-semibold">
        {mode === 'signIn' ? 'Sign in' : mode === 'register' ? 'Create an account' : 'Reset your password'}
      </h2>
      {invited && mode !== 'reset' && (
        <Banner tone="info">
          You have an invite. Create an account, or sign in if you already have one, and you will go
          straight into your room.
        </Banner>
      )}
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

      <div className="flex justify-between text-sm">
        {mode === 'signIn' ? (
          <>
            <button type="button" className="py-1 font-medium text-ink-600 hover:text-ink-900" onClick={() => setMode('register')}>
              Create an account
            </button>
            <button type="button" className="py-1 font-medium text-ink-600 hover:text-ink-900" onClick={() => setMode('reset')}>
              Forgot password
            </button>
          </>
        ) : (
          <button
            type="button"
            className="inline-flex items-center gap-1 py-1 font-medium text-ink-600 hover:text-ink-900"
            onClick={() => setMode('signIn')}
          >
            <ChevronLeftIcon className="size-4" />
            Back to sign in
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
