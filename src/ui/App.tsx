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

  const tabs = access.runBills
    ? [
        ...(household.myRoomId ? ROOM_TABS : []),
        ...BILL_TABS,
        STATS_TAB,
        ...(access.managePeople ? [PEOPLE_TAB] : []),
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
                <Button
                  variant={adminMode ? 'danger' : 'secondary'}
                  onClick={adminMode ? exitAdminMode : enterAdminMode}
                >
                  <span className="sm:hidden">{adminMode ? 'Exit admin' : 'Admin'}</span>
                  <span className="hidden sm:inline">{adminMode ? 'Exit admin mode' : 'Admin mode'}</span>
                </Button>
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
