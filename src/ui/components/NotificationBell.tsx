/** What's new, from the header. */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  buildNotifications,
  unseenCount,
  type Notification,
  type NotificationKind,
} from '../../domain/notifications';
import { landlordOf } from '../../domain/collector';
import { localDateOf } from '../../domain/dates';
import type { Household } from '../useHousehold';
import { AlertIcon, BanknoteIcon, BellIcon, CheckIcon, DocumentIcon, HouseIcon } from './icons';
import { Button, formatDate, IconButton } from './primitives';
import Sheet from './Sheet';
import { moneyStyle } from '../../domain/money';

const ICONS: Record<NotificationKind, { icon: ReactNode; tone: string }> = {
  bill: { icon: <DocumentIcon className="size-[18px]" />, tone: 'bg-ink-100 text-ink-700' },
  confirmed: { icon: <CheckIcon className="size-[18px]" />, tone: 'bg-emerald-50 text-emerald-700' },
  rejected: { icon: <AlertIcon className="size-[18px]" />, tone: 'bg-amber-50 text-amber-700' },
  landlord: { icon: <HouseIcon className="size-[18px]" />, tone: 'bg-ink-100 text-ink-700' },
  claim: { icon: <BanknoteIcon className="size-[18px]" />, tone: 'bg-emerald-50 text-emerald-700' },
  payLandlord: { icon: <HouseIcon className="size-[18px]" />, tone: 'bg-amber-50 text-amber-700' },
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
        symbol: moneyStyle(data.settings),
        landlord: landlordOf(data.settings, data.periods),
      }),
    [data.periods, data.payments, data.users, data.settings, resultsById, auth.user?.uid, myRoomId, collects],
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
      <IconButton onNight onClick={show} label={count > 0 ? `What's new, ${count} new` : "What's new"}>
        <BellIcon />
        {count > 0 && (
          <span className="absolute right-1 top-1 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-[18px] text-snow ring-2 ring-night">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </IconButton>

      {open && (
        <Sheet
          width="md"
          onClose={() => setOpen(false)}
          header={
            <>
              <h2 className="text-lg font-semibold text-ink-900">What's new</h2>
              <Button onClick={() => setOpen(false)}>Close</Button>
            </>
          }
        >
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <span className="inline-flex size-12 items-center justify-center rounded-full bg-ink-100 text-ink-500">
                <BellIcon />
              </span>
              <p className="text-sm text-ink-500">Nothing yet. New bills and payments will show up here.</p>
            </div>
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
                      className={`relative flex w-full items-start gap-3 px-5 py-3.5 text-left transition hover:bg-ink-50 ${
                        fresh ? 'bg-ink-50' : ''
                      }`}
                    >
                      {fresh && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-ink-900" />}
                      <span
                        className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full ${ICONS[notification.kind].tone}`}
                      >
                        {ICONS[notification.kind].icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm ${fresh ? 'font-medium text-ink-900' : 'text-ink-700'}`}>
                          {notification.text}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-500">
                          {formatDate(localDateOf(notification.at), data.settings.locale)}
                          {fresh && <span className="ml-1.5 font-semibold text-ink-900">New</span>}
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
