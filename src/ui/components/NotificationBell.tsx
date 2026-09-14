/** What's new, from the header. */

import { useEffect, useMemo, useState } from 'react';
import {
  buildNotifications,
  unseenCount,
  type Notification,
  type NotificationKind,
} from '../../domain/notifications';
import type { Household } from '../useHousehold';
import { Button, formatDate } from './primitives';
import Sheet from './Sheet';

const ICONS: Record<NotificationKind, string> = {
  bill: '📄',
  confirmed: '✅',
  rejected: '⚠️',
  landlord: '🏠',
  claim: '💸',
};

export default function NotificationBell({
  household,
  onOpen,
}: {
  household: Household;
  onOpen: (notification: Notification) => void;
}) {
  const { data, auth, backend, resultsById, collects, myRoomId } = household;
  const me = data.users.find((u) => u.uid === auth.user?.uid);
  const [open, setOpen] = useState(false);
  const [lastSeen, setLastSeen] = useState<string | undefined>(undefined);

  const notifications = useMemo(
    () =>
      buildNotifications({
        periods: data.periods,
        payments: data.payments,
        users: data.users,
        resultsById,
        uid: auth.user?.uid,
        roomId: myRoomId,
        collects,
        symbol: data.settings.currencySymbol,
      }),
    [data.periods, data.payments, data.users, data.settings.currencySymbol, resultsById, auth.user?.uid, myRoomId, collects],
  );

  useEffect(() => {
    if (me && !me.seenAt && backend) {
      void backend.saveUser({ ...me, seenAt: new Date().toISOString() }).catch(() => undefined);
    }
  }, [me?.uid, me?.seenAt, backend]);

  const count = unseenCount(notifications, me?.seenAt);

  const show = () => {
    setLastSeen(me?.seenAt);
    setOpen(true);
    if (me && backend) {
      void backend.saveUser({ ...me, seenAt: new Date().toISOString() }).catch(() => undefined);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label={count > 0 ? `What's new, ${count} new` : "What's new"}
        className="relative inline-flex size-9 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"
          />
        </svg>
        {count > 0 && (
          <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <Sheet
          width="md"
          header={
            <>
              <h2 className="text-base font-semibold text-ink-900">What's new</h2>
              <Button onClick={() => setOpen(false)}>Close</Button>
            </>
          }
        >
          {notifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-500">
              Nothing yet. New bills and payments will show up here.
            </p>
          ) : (
            <ul className="-mx-5 -my-5 divide-y divide-ink-100">
              {notifications.slice(0, 40).map((notification) => {
                const fresh = !!lastSeen && notification.at > lastSeen;
                return (
                  <li key={notification.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onOpen(notification);
                      }}
                      className={`flex w-full items-start gap-3 px-5 py-3 text-left transition hover:bg-ink-50 ${
                        fresh ? 'bg-sky-50/60' : ''
                      }`}
                    >
                      <span className="mt-0.5 text-base" aria-hidden>
                        {ICONS[notification.kind]}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${fresh ? 'font-medium text-ink-900' : 'text-ink-700'}`}>
                          {notification.text}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-500">
                          {formatDate(notification.at.slice(0, 10), data.settings.locale)}
                          {fresh && ' · new'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Sheet>
      )}
    </>
  );
}
