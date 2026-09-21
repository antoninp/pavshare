import { useState } from 'react';
import { useHousehold } from './useHousehold';
import LoginScreen from './components/LoginScreen';
import RoomView from './components/RoomView';
import PeriodsView from './components/PeriodsView';
import CollectView from './components/CollectView';
import PeopleView from './components/PeopleView';
import SettingsView from './components/SettingsView';
import StatsView from './components/StatsView';
import NotificationBell from './components/NotificationBell';
import { Banner, Button } from './components/primitives';

type Tab = 'mine' | 'bills' | 'collect' | 'stats' | 'people' | 'settings';

const ROOM_TABS: Array<{ id: Tab; label: string }> = [{ id: 'mine', label: 'My bill' }];

const BILL_TABS: Array<{ id: Tab; label: string }> = [
  { id: 'bills', label: 'Bills' },
  { id: 'collect', label: 'Collect' },
];

const HOUSEMATE_BILLS_TAB: { id: Tab; label: string } = { id: 'bills', label: 'Bills' };

const STATS_TAB: { id: Tab; label: string } = { id: 'stats', label: 'Stats' };
const PEOPLE_TAB: { id: Tab; label: string } = { id: 'people', label: 'People' };
const SETTINGS_TAB: { id: Tab; label: string } = { id: 'settings', label: 'Settings' };

function AdminModeLock({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? 'Admin mode is on. Switch it off' : 'Turn on admin mode'}
      title={
        on
          ? 'Admin mode is on — published bills, deleting and settings are unlocked'
          : 'Admin mode is off — published bills are locked'
      }
      className={`inline-flex size-9 items-center justify-center rounded-lg transition ${
        on ? 'bg-red-50 text-red-700 hover:bg-red-100' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900'
      }`}
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
        <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
        <path strokeLinecap="round" d={on ? 'M8 10.5V7a4 4 0 0 1 8 0' : 'M8 10.5V7a4 4 0 0 1 8 0v3.5'} />
      </svg>
    </button>
  );
}

export default function App() {
  const household = useHousehold();
  const { backend, auth, data, access, adminMode, enterAdminMode, exitAdminMode } = household;
  const [tab, setTab] = useState<Tab>('mine');

  if (!backend || auth.status === 'loading') {
    return (
      <div className="flex min-h-full items-center justify-center text-sm text-ink-500">
        Loading…
      </div>
    );
  }

  if (auth.status === 'signedOut' || !auth.user) {
    return <LoginScreen backend={backend} data={data} />;
  }

  if (!access.member) {
    return (
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-4 p-6">
        <div>
          <h1 className="text-base font-semibold text-ink-900">You're signed in</h1>
          <p className="mt-0.5 text-xs text-ink-500">
            {auth.user.displayName || auth.user.email}
          </p>
        </div>
        <Banner tone="info">
          Your login is not linked to a room yet, so there is nothing to show. Ask whoever runs the
          bills to add you under <strong>People</strong>, then sign in again.
        </Banner>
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
    : [...ROOM_TABS, HOUSEMATE_BILLS_TAB, STATS_TAB];
  const activeTab = tabs.some((t) => t.id === tab) ? tab : tabs[0]!.id;

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-ink-200 bg-white/95 backdrop-blur no-print">
        <div
          className="mx-auto w-full max-w-5xl px-4 sm:px-6"
          style={{ paddingTop: 'calc(var(--sat) + 0.75rem)' }}
        >
          <div className="flex items-center justify-between gap-3 pb-3">
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-ink-900">
                {data.settings.householdName || 'Bill Split'}
              </h1>
              <p className="truncate text-xs text-ink-500">
                {auth.user.displayName || auth.user.email}
                {` · ${auth.user.role === 'room' ? 'housemate' : auth.user.role}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {access.hasAdminMode && (
                <AdminModeLock on={adminMode} onToggle={adminMode ? exitAdminMode : enterAdminMode} />
              )}
              <NotificationBell
                household={household}
                onOpen={(notification) => setTab(notification.kind === 'claim' ? 'collect' : 'bills')}
              />
              <Button variant="ghost" onClick={() => void backend.signOut()}>
                Sign out
              </Button>
            </div>
          </div>

          {tabs.length > 1 && (
            <nav className="-mx-1 flex gap-1 overflow-x-auto pb-2">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    activeTab === t.id
                      ? 'bg-ink-900 text-white'
                      : 'text-ink-600 hover:bg-ink-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          )}
        </div>
      </header>

      <main
        className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 py-5 sm:px-6"
        style={{ paddingBottom: 'calc(var(--sab) + 2rem)' }}
      >
        {auth.pendingApproval && (
          <Banner tone="warn">
            You are signed in, but the house admin has not linked your account to a room yet. Ask
            them to add you under <strong>People</strong>.
          </Banner>
        )}

        {access.hasAdminMode && adminMode && (
          <Banner tone="warn">
            <strong className="font-semibold">Admin mode is on.</strong> You can change published
            bills, delete periods and payments, and edit the settings. Switch it off when you are
            done.
          </Banner>
        )}

        {backend.kind === 'demo' && (
          <Banner tone="warn">
            <strong className="font-semibold">Demo mode</strong> — saved in this browser only.
            Nothing is shared with your housemates until Firebase is set up.
          </Banner>
        )}

        {activeTab === 'mine' && <RoomView household={household} />}
        {activeTab === 'bills' &&
          (access.runBills ? (
            <PeriodsView household={household} />
          ) : (
            <RoomView household={household} view="bills" />
          ))}
        {activeTab === 'collect' && <CollectView household={household} />}
        {activeTab === 'stats' && <StatsView household={household} />}
        {activeTab === 'people' && <PeopleView household={household} />}
        {activeTab === 'settings' && <SettingsView household={household} />}
      </main>
    </div>
  );
}
