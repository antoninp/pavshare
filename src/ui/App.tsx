import { useEffect, useState, type ReactNode } from 'react';
import { closeInTab, openInTab, switchTo, useRoute } from './history';
import { whereTo } from '../domain/notifications';
import { heightInto } from './pinned';
import { siteName } from './siteName';
import { publicFile } from './publicFile';
import { forgetInvite, keepInvite, pendingInvite } from './pendingInvite';
import { setThemeChoice, themeChoice, type ThemeChoice } from './theme';
import { isLocal, type Backend } from '../storage';
import { SOURCE_CODE_URL } from '../about';
import { useHousehold, type Household } from './useHousehold';
import LoginScreen from './components/LoginScreen';
import RoomView from './components/RoomView';
import PeriodsView from './components/PeriodsView';
import CollectView from './components/CollectView';
import PeopleView from './components/PeopleView';
import SettingsView from './components/SettingsView';
import StatsView from './components/StatsView';
import NotificationBell from './components/NotificationBell';
import PayToField from './components/PayToField';
import Sheet from './components/Sheet';
import { houseName } from '../domain/houses';
import { Banner, Button, IconButton, Segmented } from './components/primitives';
import {
  ChartIcon,
  ChevronRightIcon,
  DocumentIcon,
  LockIcon,
  LockOpenIcon,
  MoreIcon,
  PeopleIcon,
  ReceiptIcon,
  SignOutIcon,
  SlidersIcon,
  WalletIcon,
} from './components/icons';

type Tab = 'mine' | 'bills' | 'collect' | 'stats' | 'people' | 'settings';

interface TabDef {
  id: Tab;
  label: string;
  icon: ReactNode;
}

const ROOM_TABS: TabDef[] = [{ id: 'mine', label: 'My share', icon: <ReceiptIcon /> }];

const BILL_TABS: TabDef[] = [
  { id: 'bills', label: 'Bills', icon: <DocumentIcon /> },
  { id: 'collect', label: 'Collect', icon: <WalletIcon /> },
];

const STATS_TAB: TabDef = { id: 'stats', label: 'Stats', icon: <ChartIcon /> };
const PEOPLE_TAB: TabDef = { id: 'people', label: 'People', icon: <PeopleIcon /> };
const SETTINGS_TAB: TabDef = { id: 'settings', label: 'Settings', icon: <SlidersIcon /> };

const MORE = 'more';

const headerHeight = heightInto('--header-height');
const adminStripHeight = heightInto('--admin-strip');

function AdminModeLock({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? 'Admin mode is on. Switch it off' : 'Turn on admin mode'}
      title={
        on
          ? 'Admin mode is on. Published bills, deleting and settings are unlocked.'
          : 'Admin mode is off. Published bills are locked.'
      }
      className={`inline-flex size-11 items-center justify-center rounded-xl transition active:scale-95 sm:size-10 ${
        on ? 'bg-red-500 text-snow hover:bg-red-600' : 'text-wall/80 hover:bg-snow/10 hover:text-wall'
      }`}
    >
      {on ? <LockOpenIcon /> : <LockIcon />}
    </button>
  );
}

function initialsOf(name: string): string {
  const words = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? '?').slice(0, 1);
  return letters.toUpperCase();
}

function roleName(role: string | undefined): string {
  return role === 'room' || !role ? 'housemate' : role;
}

function AccountSheet({ household, onClose }: { household: Household; onClose: () => void }) {
  const { auth, backend, data, myRoomId } = household;
  const user = auth.user!;
  const name = user.displayName || user.email;
  const room = data.rooms.find((r) => r.id === myRoomId);
  const [theme, setTheme] = useState<ThemeChoice>(themeChoice);
  return (
    <Sheet
      onClose={onClose}
      header={
        <>
          <h2 className="text-lg font-semibold text-ink-900">Your account</h2>
          <Button onClick={onClose}>Close</Button>
        </>
      }
      footer={
        <Button className="w-full" onClick={() => void backend?.signOut()}>
          <SignOutIcon className="size-[18px]" />
          Sign out
        </Button>
      }
    >
      <div className="flex items-center gap-4">
        <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-night font-display text-xl font-semibold text-wall">
          {initialsOf(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-semibold text-ink-900">{name}</p>
          {user.displayName && user.email && (
            <p className="truncate text-sm text-ink-500">{user.email}</p>
          )}
          <p className="mt-0.5 text-sm text-ink-600">
            {data.settings.householdName && <span className="block">{data.settings.householdName}</span>}
            {capitalise(roleName(user.role))}
            {room &&
              `, ${/\b(house|room|flat|unit)\b/i.test(room.name) ? room.name : `${room.name}'s room`}${
                data.houses.length <= 1 ||
                room.name.toLowerCase().includes(`house ${houseName(data.houses, room.houseId)}`.toLowerCase())
                  ? ''
                  : ` in house ${houseName(data.houses, room.houseId)}`
              }`}
          </p>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink-700">Appearance</span>
        <Segmented
          label="Appearance"
          options={[
            { value: 'system' as const, label: 'Auto' },
            { value: 'light' as const, label: 'Light' },
            { value: 'dark' as const, label: 'Dark' },
          ]}
          value={theme}
          onChange={(choice) => {
            setTheme(choice);
            setThemeChoice(choice);
          }}
        />
      </div>

      {household.access.runBills && (
        <div className="mt-6">
          <PayToField household={household} />
        </div>
      )}

      {isLocal(backend) && (
        <div className="mt-5">
          {backend.kind === 'sandbox' ? (
            <Banner tone="info">
              <strong className="font-semibold">Sandbox.</strong> A copy of the live data, in this
              browser only: nothing here reaches the live app. Sign out to be someone else.
            </Banner>
          ) : (
            <Banner tone="warn">
              <strong className="font-semibold">Demo mode.</strong> Everything is saved in this
              browser only, and nothing is shared with your housemates until Firebase is set up.
              Sign out to try the app as someone else.
            </Banner>
          )}
        </div>
      )}

      <p className="mt-6 text-sm text-ink-500">
        Pavshare is free software.{' '}
        <a
          href={SOURCE_CODE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink-700 underline decoration-ink-300 underline-offset-2 hover:text-ink-900"
        >
          Source code
        </a>
      </p>
    </Sheet>
  );
}

function JoinRoom({ backend }: { backend: Backend }) {
  const [code] = useState(pendingInvite);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    backend
      .joinWithInvite(code)
      .catch((error: unknown) =>
        setProblem(error instanceof Error ? error.message : 'That invite link did not work. Ask for a new one.'),
      )
      .finally(forgetInvite);
  }, [backend, code]);

  if (code && !problem) return <Banner tone="info">Putting you in your room…</Banner>;
  return (
    <>
      {problem && <Banner tone="warn">{problem}</Banner>}
      <Banner tone="info">
        Your login is not linked to a room yet, so there is nothing to show. Ask whoever runs the
        bills for an invite link, or to add you under <strong>People</strong>.
      </Banner>
    </>
  );
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default function App() {
  const household = useHousehold();
  const { backend, auth, data, access, adminMode, enterAdminMode, exitAdminMode } = household;
  const route = useRoute();
  const tab = route.tab as Tab | null;
  const [accountOpen, setAccountOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const uid = auth.user?.uid;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [uid]);

  if (route.tab === 'join' && route.id) keepInvite(route.id);
  useEffect(() => {
    if (route.tab === 'join') switchTo({ tab: null, id: null });
  }, [route.tab]);
  useEffect(() => {
    if (access.member) forgetInvite();
  }, [access.member]);

  if (!backend || auth.status === 'loading') {
    return (
      <div className="flex min-h-full items-center justify-center bg-night">
        <img
          src={publicFile('icon-192.png')}
          alt="Loading"
          width={72}
          height={72}
          className="size-18 animate-pulse rounded-2xl"
        />
      </div>
    );
  }

  if (auth.status === 'signedOut' || !auth.user) {
    return <LoginScreen backend={backend} data={data} />;
  }

  if (!access.member) {
    return (
      <div
        className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-5 p-6"
        style={{ paddingTop: 'calc(var(--sat) + 1.5rem)', paddingBottom: 'calc(var(--sab) + 1.5rem)' }}
      >
        <div className="flex items-center gap-3">
          <img src={publicFile('icon-192.png')} alt="" width={48} height={48} className="size-12 rounded-xl" />
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-ink-900">You're signed in</h1>
            <p className="truncate text-sm text-ink-500">{auth.user.displayName || auth.user.email}</p>
          </div>
        </div>
        <JoinRoom backend={backend} />
        <Button onClick={() => void backend.signOut()}>Sign out</Button>
      </div>
    );
  }

  const tabs = access.runBills
    ? [
        ...(household.myRoomId ? ROOM_TABS : []),
        ...BILL_TABS,
        STATS_TAB,
        ...(access.managePeople && (access.manageAdmins || access.unlocked) ? [PEOPLE_TAB] : []),
        ...(access.unlocked ? [SETTINGS_TAB] : []),
      ]
    :
      [...ROOM_TABS, STATS_TAB];
  const activeTab = tabs.some((t) => t.id === tab) ? tab : tabs[0]!.id;

  const overflow = tabs.length > 5 ? tabs.slice(4) : [];
  const phoneTabs: Array<Omit<TabDef, 'id'> & { id: Tab | typeof MORE }> =
    overflow.length > 0
      ? [...tabs.slice(0, 4), { id: MORE, label: 'More', icon: <MoreIcon /> }]
      : tabs;

  const go = (next: Tab) => {
    if (next === activeTab) {
      if (route.id) closeInTab({ tab: next, id: null });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    switchTo({ tab: next, id: null });
    window.scrollTo(0, 0);
  };

  const name = auth.user.displayName || auth.user.email;

  const activeLabel = tabs.find((t) => t.id === activeTab)?.label ?? '';
  const localLabel =
    backend.kind === 'sandbox' ? 'Sandbox' : backend.kind === 'demo' ? 'Demo' : null;

  const adminStrip = (
    className: string,
    style?: React.CSSProperties,
    ref?: React.Ref<HTMLDivElement>,
  ) =>
    access.hasAdminMode &&
    adminMode && (
      <div ref={ref} className={`bg-red-600 text-snow no-print ${className}`} style={style}>
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-1.5 sm:px-6">
          <p className="min-w-0 text-[13px] leading-snug">
            <strong className="font-semibold">Admin mode is on.</strong>{' '}
            <span className="text-snow/85">Published bills, deleting and settings are unlocked.</span>
          </p>
          <button
            type="button"
            onClick={exitAdminMode}
            className="shrink-0 rounded-lg bg-snow/15 px-2.5 py-1 text-[13px] font-semibold transition hover:bg-snow/25"
          >
            Switch off
          </button>
        </div>
      </div>
    );

  return (
    <div className="flex min-h-full flex-col">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-30 bg-night sm:hidden"
        style={{ height: 'var(--sat)' }}
      />
      <header ref={headerHeight} className="on-night z-20 bg-night text-wall no-print sm:sticky sm:top-0">
        <div
          className="mx-auto w-full max-w-5xl px-4 sm:px-6"
          style={{ paddingTop: 'calc(var(--sat) + 0.625rem)' }}
        >
          <div className="flex items-center justify-between gap-3 pb-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={publicFile('icon-192.png')}
                alt=""
                width={36}
                height={36}
                className="size-9 shrink-0 rounded-[10px] ring-1 ring-snow/10"
              />
              <h1 className="flex min-w-0 items-center gap-2 text-[22px] font-semibold leading-tight text-wall sm:hidden">
                <span className="truncate">{activeLabel}</span>
                {localLabel && (
                  <span className="shrink-0 rounded-full bg-amber-400 px-1.5 font-sans text-[10px] font-bold leading-4 text-night">
                    {localLabel}
                  </span>
                )}
              </h1>
              <div className="hidden min-w-0 sm:block">
                <h1 className="truncate text-[17px] font-semibold leading-tight text-wall">
                  {data.settings.householdName || siteName()}
                </h1>
                <p className="flex items-center gap-1.5 text-xs text-glass">
                  <span className="truncate">
                    {name}, {roleName(auth.user.role)}
                  </span>
                  {localLabel && (
                    <span className="shrink-0 rounded-full bg-amber-400 px-1.5 text-[10px] font-bold leading-4 text-night">
                      {localLabel}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="-mr-1.5 flex shrink-0 items-center gap-0.5">
              {access.hasAdminMode && (
                <AdminModeLock on={adminMode} onToggle={adminMode ? exitAdminMode : enterAdminMode} />
              )}
              <NotificationBell
                household={household}
                onOpen={(notification) => {
                  const to = whereTo(notification, access.runBills);
                  if (to.id) openInTab(to);
                  else go(to.tab);
                }}
              />
              <IconButton onNight label="Your account" onClick={() => setAccountOpen(true)}>
                <span className="inline-flex size-8 items-center justify-center rounded-full bg-wall font-display text-[13px] font-semibold text-night">
                  {initialsOf(name)}
                </span>
              </IconButton>
            </div>
          </div>

          {tabs.length > 1 && (
            <nav aria-label="Sections" className="-mx-1 hidden gap-1 sm:flex">
              {tabs.map((t) => {
                const on = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => go(t.id)}
                    aria-current={on ? 'page' : undefined}
                    className={`relative flex items-center gap-2 rounded-t-lg px-3 pb-3 pt-1.5 text-sm font-semibold transition ${
                      on ? 'text-wall' : 'text-glass hover:text-wall'
                    }`}
                  >
                    <span className="[&>svg]:size-[18px]">{t.icon}</span>
                    {t.label}
                    {on && (
                      <span aria-hidden className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-wall" />
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {adminStrip('hidden sm:block')}
      </header>
      {adminStrip('sticky z-20 sm:hidden', { top: 'var(--sat)' }, adminStripHeight)}

      <main
        className="mx-auto w-full max-w-5xl flex-1 space-y-4 overflow-x-clip px-4 py-5 sm:px-6 sm:py-6"
        style={{ paddingBottom: 'calc(var(--sab) + var(--tabbar) + 2rem)' }}
      >
        {auth.pendingApproval && (
          <Banner tone="warn">
            You are signed in, but the house admin has not linked your account to a room yet. Ask
            them to add you under <strong>People</strong>.
          </Banner>
        )}

        {activeTab === 'mine' && <RoomView household={household} />}
        {activeTab === 'bills' && access.runBills && <PeriodsView household={household} />}
        {activeTab === 'collect' && <CollectView household={household} />}
        {activeTab === 'stats' && <StatsView household={household} />}
        {activeTab === 'people' && <PeopleView household={household} />}
        {activeTab === 'settings' && <SettingsView household={household} />}
      </main>

      {tabs.length > 1 && (
        <nav
          aria-label="Sections"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-white/95 backdrop-blur sm:hidden no-print"
          style={{ paddingBottom: 'var(--sab)' }}
        >
          <div
            className="grid h-16"
            style={{ gridTemplateColumns: `repeat(${phoneTabs.length}, minmax(0, 1fr))` }}
          >
            {phoneTabs.map((t) => {
              const on =
                t.id === MORE ? overflow.some((o) => o.id === activeTab) : activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => (t.id === MORE ? setMoreOpen(true) : go(t.id))}
                  aria-current={on ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                    on ? 'text-ink-900' : 'text-ink-400 active:text-ink-700'
                  }`}
                >
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition [&>svg]:size-[21px] ${
                      on ? 'bg-ink-900 text-white' : ''
                    }`}
                  >
                    {t.icon}
                  </span>
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {accountOpen && <AccountSheet household={household} onClose={() => setAccountOpen(false)} />}

      {moreOpen && (
        <Sheet
          onClose={() => setMoreOpen(false)}
          header={
            <>
              <h2 className="text-lg font-semibold text-ink-900">More</h2>
              <Button onClick={() => setMoreOpen(false)}>Close</Button>
            </>
          }
        >
          <ul className="-mx-5 -my-5 divide-y divide-ink-100">
            {overflow.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    go(t.id);
                  }}
                  aria-current={activeTab === t.id ? 'page' : undefined}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left font-semibold text-ink-900 transition hover:bg-ink-50"
                >
                  <span className="text-ink-500">{t.icon}</span>
                  <span className="flex-1">{t.label}</span>
                  <ChevronRightIcon className="size-[18px] text-ink-400" />
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}
