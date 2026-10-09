/** The rooms, and which login speaks for each of them. */

import { useState } from 'react';
import { formatMoney } from '../../domain/money';
import type { Room, UserProfile } from '../../domain/types';
import { newId } from '../../storage';
import type { Household } from '../useHousehold';
import { ChevronRightIcon } from './icons';
import { Badge, Banner, Button, Card, Empty, Field, formatDate, inputClass } from './primitives';
import Sheet, { focusOnOpen } from './Sheet';

export default function PeopleView({ household }: { household: Household }) {
  const { data, backend, ledgerFor, auth, access } = household;
  const symbol = data.settings.currencySymbol;
  const [editing, setEditing] = useState<Room | null>(null);

  const saveRoom = async (room: Room) => {
    await backend?.saveRoom(room);
    setEditing(null);
  };

  const removeRoom = async (room: Room) => {
    const balance = ledgerFor(room.id).balanceCents;
    const warning =
      balance !== 0
        ? `\n\n${room.name} still has a balance of ${formatMoney(balance, symbol)}. Give the room a moved-out date instead, so the history stays readable.`
        : '';
    if (!confirm(`Delete ${room.name}? Past splits will no longer show their share.${warning}`)) {
      return;
    }
    await backend?.deleteRoom(room.id);
    setEditing(null);
  };

  const today = new Date().toISOString().slice(0, 10);

  const assign = async (user: UserProfile, patch: Partial<UserProfile>) => {
    await backend?.saveUser({ ...user, ...patch });
  };

  const houseIds = [
    ...data.houses.map((h) => h.id),
    ...data.rooms.map((r) => r.houseId).filter((id) => !data.houses.some((h) => h.id === id)),
  ];
  const houseGroups = [...new Set(houseIds)]
    .map((houseId) => ({ houseId, rooms: data.rooms.filter((r) => r.houseId === houseId) }))
    .filter((group) => group.rooms.length > 0);

  return (
    <div className="space-y-4">
      <Card
        title="Rooms"
        subtitle="Each room pays as one, however many live in it."
        actions={
          <Button
            variant="primary"
            onClick={() =>
              setEditing({
                id: newId('room'),
                name: '',
                houseId: data.houses[0]?.id ?? 'A',
                persons: 1,
                active: true,
              })
            }
          >
            Add room
          </Button>
        }
      >
        {data.rooms.length === 0 ? (
          <Empty>No rooms yet.</Empty>
        ) : (
          houseGroups.map(({ houseId, rooms }) => (
            <section key={houseId}>
            <h3 className="border-b border-ink-100 bg-ink-50 px-4 py-1.5 font-sans text-xs font-semibold text-ink-500 sm:px-5">
              House {houseId}
            </h3>
            <ul className="divide-y divide-ink-100">
              {rooms.map((room) => {
                const logins = data.users.filter((u) => u.roomId === room.id);
                return (
                  <li key={room.id}>
                    <button
                      type="button"
                      onClick={() => setEditing(room)}
                      className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink-50 sm:px-5"
                    >
                      <span
                        aria-hidden
                        className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold ${
                          room.until && room.until < today ? 'bg-ink-50 text-ink-400' : 'bg-ink-100 text-ink-700'
                        }`}
                      >
                        {monogram(room.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink-900">{room.name}</span>
                          {room.from && room.from > today && (
                            <Badge>moves in {formatDate(room.from, data.settings.locale)}</Badge>
                          )}
                          {room.until && (
                            <Badge tone={room.until < today ? 'neutral' : 'amber'}>
                              {room.until < today ? 'moved out' : 'moves out'}{' '}
                              {formatDate(room.until, data.settings.locale)}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-ink-500">
                          {room.persons} {room.persons === 1 ? 'person' : 'people'}
                          {', '}
                          {logins.length === 0
                            ? 'no login linked'
                            : logins.map((l) => l.email).join(', ')}
                        </p>
                      </div>
                      <ChevronRightIcon className="size-[18px] shrink-0 text-ink-300 transition group-hover:text-ink-500" />
                    </button>
                  </li>
                );
              })}
            </ul>
            </section>
          ))
        )}
      </Card>

      <Card
        title="Logins"
        subtitle="Put each login in a room and give it a role. Managers run the bills; only an admin can make an admin."
      >
        {backend?.kind === 'demo' ? (
          <div className="px-4 py-4 sm:px-5">
            <Banner tone="info">
              Demo mode has no real accounts: you just pick a name to sign in as. Set up Firebase
              (see the README) to give each room its own email and password.
            </Banner>
          </div>
        ) : data.users.length === 0 ? (
          <Empty>Nobody has signed up yet.</Empty>
        ) : (
          <ul className="divide-y divide-ink-100">
            {data.users.map((user) => (
              <li
                key={user.uid}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0">
                  <div className="font-medium text-ink-900">
                    {user.displayName || user.email}
                    {user.uid === auth.user?.uid && (
                      <span className="ml-2 text-xs font-normal text-ink-400">(you)</span>
                    )}
                  </div>
                  <p className="truncate text-xs text-ink-500">{user.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className="rounded-xl border border-ink-200 bg-white px-2.5 py-1.5 text-base sm:text-sm"
                    value={user.roomId ?? ''}
                    onChange={(e) => void assign(user, { roomId: e.target.value || undefined })}
                  >
                    <option value="">No room</option>
                    {data.rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="rounded-xl border border-ink-200 bg-white px-2.5 py-1.5 text-base sm:text-sm"
                    value={user.role}
                    disabled={
                      user.uid === auth.user?.uid || (user.role === 'admin' && !access.manageAdmins)
                    }
                    title={
                      user.uid === auth.user?.uid
                        ? 'You cannot change your own role. That could lock everyone out.'
                        : user.role === 'admin' && !access.manageAdmins
                          ? 'Only an admin can change an admin.'
                          : undefined
                    }
                    onChange={(e) => void assign(user, { role: e.target.value as UserProfile['role'] })}
                  >
                    <option value="room">Housemate</option>
                    <option value="manager">Manager</option>
                    {(access.manageAdmins || user.role === 'admin') && (
                      <option value="admin">Admin</option>
                    )}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        )}
        {backend?.kind === 'firebase' && (
          <p className="border-t border-ink-100 px-4 py-2.5 text-xs text-ink-500 sm:px-5">
            Housemates sign up themselves from the login screen, then appear here for you to link
            to a room. To remove someone's access for good, delete their account in the Firebase
            console as well.
          </p>
        )}
      </Card>

      {editing && (
        <RoomDialog
          room={editing}
          houses={data.houses}
          onSave={saveRoom}
          onDelete={
            access.manageAdmins && data.rooms.some((r) => r.id === editing.id)
              ? () => void removeRoom(editing)
              : undefined
          }
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function monogram(name: string): string {
  const house = /\bhouse\s+(\w+)/i.exec(name);
  if (house) return house[1]!.toUpperCase().slice(0, 3);
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '?') + (words[1]?.[0] ?? '')).toUpperCase();
}

function RoomDialog({
  room: initial,
  houses,
  onSave,
  onDelete,
  onCancel,
}: {
  room: Room;
  houses: Array<{ id: string; name: string }>;
  onSave: (room: Room) => Promise<void>;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const [room, setRoom] = useState(initial);
  const [busy, setBusy] = useState(false);
  const patch = (next: Partial<Room>) => setRoom((r) => ({ ...r, ...next }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await onSave({ ...room, active: !room.until || room.until >= new Date().toISOString().slice(0, 10) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      onClose={busy ? undefined : onCancel}
      onSubmit={submit}
      header={
        <div>
          <h2 className="text-lg font-semibold leading-snug text-ink-900">
            {onDelete ? 'Edit room' : 'Add room'}
          </h2>
        </div>
      }
      footer={
        <div className="flex gap-2">
          {onDelete && (
            <Button variant="danger" onClick={onDelete} disabled={busy}>
              Delete
            </Button>
          )}
          <Button className="ml-auto" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !room.name.trim()}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Field label="Name">
          <input
            className={inputClass}
            value={room.name}
            onChange={(e) => patch({ name: e.target.value })}
            autoFocus={focusOnOpen}
            required
          />
        </Field>
        <Field label="House">
          <select
            className={inputClass}
            value={room.houseId}
            onChange={(e) => patch({ houseId: e.target.value })}
          >
            {houses.map((house) => (
              <option key={house.id} value={house.id}>
                House {house.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="How many people live here"
          hint="Used as the weight for per-person charges."
        >
          <input
            className={inputClass}
            type="number"
            inputMode="numeric"
            min={0}
            value={room.persons}
            onChange={(e) => patch({ persons: Number(e.target.value) })}
          />
        </Field>
        <div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Moved in">
              <input
                className={inputClass}
                type="date"
                value={room.from ?? ''}
                onChange={(e) => patch({ from: e.target.value || undefined })}
              />
            </Field>
            <Field label="Moved out">
              <input
                className={inputClass}
                type="date"
                value={room.until ?? ''}
                onChange={(e) => patch({ until: e.target.value || undefined })}
              />
            </Field>
          </div>
          <p className="mt-1.5 text-xs leading-snug text-ink-500">
            Optional. A room only pays for the days of a bill between these dates. When someone
            leaves, give the room a moved-out date rather than deleting it.
          </p>
        </div>
        <Field label="Note (optional)">
          <input
            className={inputClass}
            value={room.note ?? ''}
            onChange={(e) => patch({ note: e.target.value || undefined })}
          />
        </Field>
      </div>
    </Sheet>
  );
}
