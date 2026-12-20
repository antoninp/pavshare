/** The rooms, and which login speaks for each of them. */

import { useState } from 'react';
import { localDate } from '../../domain/dates';
import { houseName } from '../../domain/houses';
import { formatMoney, moneyStyle } from '../../domain/money';
import type { Room, UserProfile } from '../../domain/types';
import { newId } from '../../storage';
import type { Household } from '../useHousehold';
import { ChevronRightIcon, PlusIcon } from './icons';
import { Badge, Button, Card, Empty, Field, formatDate, inputClass } from './primitives';
import RoomInvite from './RoomInvite';
import Sheet, { focusOnOpen } from './Sheet';

export default function PeopleView({ household }: { household: Household }) {
  const { data, backend, ledgerFor, auth, access } = household;
  const symbol = moneyStyle(data.settings);
  const [editing, setEditing] = useState<Room | null>(null);
  const [loginOpen, setLoginOpen] = useState<string | null>(null);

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

  const today = localDate();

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

  const roleRank = { admin: 0, manager: 1, room: 2 } as const;
  const logins = [...data.users].sort(
    (a, b) =>
      roleRank[a.role] - roleRank[b.role] ||
      (a.displayName || a.email).localeCompare(b.displayName || b.email),
  );
  const waiting = logins.filter((u) => u.role === 'room' && !u.roomId);
  const roomName = (id: string | undefined) => data.rooms.find((r) => r.id === id)?.name;
  const editingLogin = data.users.find((u) => u.uid === loginOpen);

  return (
    <div className="space-y-4">
      {waiting.length > 0 && (
        <Card
          title={`Waiting for a room (${waiting.length})`}
          subtitle="They have signed up, and see nothing until you put them in a room."
        >
          <ul className="divide-y divide-ink-100">
            {waiting.map((user) => (
              <li key={user.uid} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <Monogram text={initials(user.displayName || user.email)} tone="amber" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink-900">{user.displayName || user.email}</div>
                    {user.displayName && <div className="truncate text-xs text-ink-500">{user.email}</div>}
                  </div>
                </div>
                <select
                  aria-label={`Room for ${user.displayName || user.email}`}
                  className={`${inputClass} w-auto py-1.5`}
                  value=""
                  onChange={(e) => e.target.value && void assign(user, { roomId: e.target.value })}
                >
                  <option value="">Put in a room…</option>
                  {data.rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </Card>
      )}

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
                houseId: data.houses[0]?.id ?? '',
                persons: 1,
                active: true,
              })
            }
          >
            <PlusIcon className="size-[18px]" />
            Add room
          </Button>
        }
      >
        {data.rooms.length === 0 ? (
          <Empty>No rooms yet.</Empty>
        ) : (
          houseGroups.map(({ houseId, rooms }) => {
            const people = rooms
              .filter((r) => !(r.until && r.until < today))
              .reduce((a, r) => a + r.persons, 0);
            return (
              <section key={houseId}>
                <h3 className="flex justify-between gap-3 border-b border-ink-100 bg-ink-50 px-4 py-1.5 font-sans text-xs font-semibold text-ink-500 sm:px-5">
                  <span>House {houseName(data.houses, houseId)}</span>
                  <span className="font-medium">
                    {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}, {people}{' '}
                    {people === 1 ? 'person' : 'people'}
                  </span>
                </h3>
                <ul className="divide-y divide-ink-100">
                  {rooms.map((room) => {
                    const signIns = data.users.filter((u) => u.roomId === room.id);
                    const gone = !!room.until && room.until < today;
                    return (
                      <li key={room.id}>
                        <button
                          type="button"
                          onClick={() => setEditing(room)}
                          className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink-50 sm:px-5"
                        >
                          <Monogram text={monogram(room.name)} tone={gone ? 'faded' : 'ink'} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink-900">{room.name}</span>
                              {room.from && room.from > today && (
                                <Badge>moves in {formatDate(room.from, data.settings.locale)}</Badge>
                              )}
                              {room.until && (
                                <Badge tone={gone ? 'neutral' : 'amber'}>
                                  {gone ? 'moved out' : 'moves out'} {formatDate(room.until, data.settings.locale)}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-ink-500">
                              {room.persons} {room.persons === 1 ? 'person' : 'people'},{' '}
                              {signIns.length === 0
                                ? 'no login yet'
                                : `${signIns.map((u) => u.displayName || u.email).join(' & ')} ${signIns.length === 1 ? 'signs' : 'sign'} in`}
                            </p>
                          </div>
                          <ChevronRightIcon className="size-[18px] shrink-0 text-ink-300 transition group-hover:text-ink-500" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}
      </Card>

      <Card title="Logins" subtitle="Who can sign in, their room, and what they can do.">
        {logins.length === 0 ? (
          <Empty>Nobody has signed up yet.</Empty>
        ) : (
          <ul className="divide-y divide-ink-100">
            {logins.map((user) => (
              <li key={user.uid}>
                <button
                  type="button"
                  onClick={() => setLoginOpen(user.uid)}
                  className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink-50 sm:px-5"
                >
                  <Monogram text={initials(user.displayName || user.email)} tone="ink" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold text-ink-900">
                        {user.displayName || user.email}
                      </span>
                      {user.uid === auth.user?.uid && <span className="text-xs text-ink-500">you</span>}
                      <Badge tone={user.role === 'room' ? 'neutral' : 'night'}>{ROLE_NAMES[user.role]}</Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-500">
                      {roomName(user.roomId) ? roomLabel(roomName(user.roomId)!) : 'No room'}
                      {user.displayName && `, ${user.email}`}
                    </p>
                  </div>
                  <ChevronRightIcon className="size-[18px] shrink-0 text-ink-300 transition group-hover:text-ink-500" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-ink-100 px-4 py-2.5 text-xs leading-snug text-ink-500 sm:px-5">
          {backend?.kind === 'sandbox'
            ? 'In the sandbox you sign in as anyone in the copy, without a password.'
            : backend?.kind === 'demo'
            ? 'In the demo these are made up: you pick a name to sign in as.'
            : 'Open a room to send its invite link, or put whoever signs up into a room here. To remove someone for good, also delete their account in the Firebase console.'}
        </p>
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
          invite={
            data.rooms.some((r) => r.id === editing.id) ? (
              <RoomInvite household={household} roomId={editing.id} />
            ) : undefined
          }
        />
      )}

      {editingLogin && (
        <LoginSheet
          user={editingLogin}
          rooms={data.rooms}
          isYou={editingLogin.uid === auth.user?.uid}
          canMakeAdmins={access.manageAdmins}
          onChange={(patch) => void assign(editingLogin, patch)}
          onClose={() => setLoginOpen(null)}
        />
      )}
    </div>
  );
}

function roomLabel(name: string): string {
  return /\b(house|room|flat|unit)\b/i.test(name) ? name : `${name}'s room`;
}

const ROLE_NAMES: Record<UserProfile['role'], string> = {
  admin: 'Admin',
  manager: 'Manager',
  room: 'Housemate',
};

const ROLE_HELP: Record<UserProfile['role'], string> = {
  room: 'Sees their own share and the house stats, and says when they have paid.',
  manager: 'Also adds bills, collects payments, and puts people in rooms.',
  admin: 'Everything, including making admins and deleting rooms and logins.',
};

function Monogram({ text, tone }: { text: string; tone: 'ink' | 'faded' | 'amber' }) {
  const tones = {
    ink: 'bg-ink-100 text-ink-700',
    faded: 'bg-ink-50 text-ink-400',
    amber: 'bg-amber-50 text-amber-800',
  };
  return (
    <span
      aria-hidden
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold ${tones[tone]}`}
    >
      {text}
    </span>
  );
}

function LoginSheet({
  user,
  rooms,
  isYou,
  canMakeAdmins,
  onChange,
  onClose,
}: {
  user: UserProfile;
  rooms: Room[];
  isYou: boolean;
  canMakeAdmins: boolean;
  onChange: (patch: Partial<UserProfile>) => void;
  onClose: () => void;
}) {
  const roleLocked = isYou || (user.role === 'admin' && !canMakeAdmins);
  return (
    <Sheet
      onClose={onClose}
      header={
        <>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold leading-snug text-ink-900">
              {user.displayName || user.email}
            </h2>
            {user.displayName && <p className="mt-0.5 truncate text-xs text-ink-500">{user.email}</p>}
          </div>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Room" hint="The room whose bills this login sees and pays.">
          <select
            className={inputClass}
            value={user.roomId ?? ''}
            onChange={(e) => onChange({ roomId: e.target.value || undefined })}
          >
            <option value="">No room</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Role"
          hint={
            isYou
              ? 'You cannot change your own role: that could lock everyone out.'
              : user.role === 'admin' && !canMakeAdmins
                ? 'Only an admin can change an admin.'
                : ROLE_HELP[user.role]
          }
        >
          <select
            className={inputClass}
            value={user.role}
            disabled={roleLocked}
            onChange={(e) => onChange({ role: e.target.value as UserProfile['role'] })}
          >
            <option value="room">Housemate</option>
            <option value="manager">Manager</option>
            {(canMakeAdmins || user.role === 'admin') && <option value="admin">Admin</option>}
          </select>
        </Field>
      </div>
    </Sheet>
  );
}

function monogram(name: string): string {
  const house = /\bhouse\s+(\w+)/i.exec(name);
  if (house) return house[1]!.toUpperCase().slice(0, 3);
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '?') + (words[1]?.[0] ?? '')).toUpperCase();
}

function initials(name: string): string {
  const words = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? '?') + (words[1]?.[0] ?? '')).toUpperCase();
}

function RoomDialog({
  room: initial,
  houses,
  onSave,
  onDelete,
  onCancel,
  invite,
}: {
  room: Room;
  houses: Array<{ id: string; name: string }>;
  onSave: (room: Room) => Promise<void>;
  onDelete?: () => void;
  onCancel: () => void;
  invite?: React.ReactNode;
}) {
  const [room, setRoom] = useState(initial);
  const [busy, setBusy] = useState(false);
  const patch = (next: Partial<Room>) => setRoom((r) => ({ ...r, ...next }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await onSave({ ...room, active: !room.until || room.until >= localDate() });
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
        {invite}
      </div>
    </Sheet>
  );
}
