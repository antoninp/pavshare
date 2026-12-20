/** Settings: the household's houses. */

import { useState } from 'react';
import { cannotRemoveHouse, houseNameProblem, usesOfHouse, withHouse } from '../../domain/houses';
import type { House } from '../../domain/types';
import { newId } from '../../storage';
import type { Household } from '../useHousehold';
import { ChevronRightIcon, PlusIcon } from './icons';
import { Button, Card, Field, inputClass } from './primitives';
import Sheet, { focusOnOpen } from './Sheet';

function count(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

export default function HousesCard({ household }: { household: Household }) {
  const { data, backend } = household;
  const [editing, setEditing] = useState<House | null>(null);

  return (
    <Card
      title="Houses"
      actions={
        <Button onClick={() => setEditing({ id: newId('house'), name: '' })}>
          <PlusIcon className="size-[18px]" />
          Add a house
        </Button>
      }
    >
      <ul className="divide-y divide-ink-100">
        {data.houses.map((house) => {
          const { rooms, bills } = usesOfHouse(data, house.id);
          return (
            <li key={house.id}>
              <button
                type="button"
                onClick={() => setEditing(house)}
                className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink-50 sm:px-5"
              >
                <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">House {house.name}</span>
                <span className="shrink-0 text-xs text-ink-500">
                  {count(rooms, 'room', 'rooms')}, {count(bills, 'bill', 'bills')}
                </span>
                <ChevronRightIcon className="size-[18px] text-ink-300 transition group-hover:text-ink-500" />
              </button>
            </li>
          );
        })}
      </ul>

      {editing && (
        <HouseSheet
          house={editing}
          houses={data.houses}
          isNew={!data.houses.some((h) => h.id === editing.id)}
          cannotRemove={cannotRemoveHouse(data, editing.id)}
          onCancel={() => setEditing(null)}
          onSave={async (house) => {
            await backend?.saveHouses(withHouse(data.houses, house));
            setEditing(null);
          }}
          onDelete={async () => {
            await backend?.saveHouses(data.houses.filter((h) => h.id !== editing.id));
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

function HouseSheet({
  house: initial,
  houses,
  isNew,
  cannotRemove,
  onCancel,
  onSave,
  onDelete,
}: {
  house: House;
  houses: House[];
  isNew: boolean;
  cannotRemove: string | null;
  onCancel: () => void;
  onSave: (house: House) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [name, setName] = useState(initial.name);
  const [busy, setBusy] = useState(false);
  const problem = houseNameProblem(houses, name, initial.id);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (problem) return;
    setBusy(true);
    try {
      await onSave({ ...initial, name });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      onClose={busy ? undefined : onCancel}
      onSubmit={submit}
      header={
        <h2 className="truncate text-lg font-semibold leading-snug text-ink-900">
          {isNew ? 'New house' : `House ${initial.name}`}
        </h2>
      }
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <Button
              variant="danger"
              disabled={busy || !!cannotRemove}
              onClick={() => {
                if (confirm(`Remove house ${initial.name}?`)) {
                  setBusy(true);
                  void onDelete().finally(() => setBusy(false));
                }
              }}
            >
              Remove
            </Button>
          )}
          <Button className="ml-auto" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !!problem}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field
          label="Name"
          hint={
            name.trim() && problem
              ? problem
              : `Shown as "House ${name.trim() || 'B'}", and in messages to the group chat.`
          }
        >
          <input
            className={inputClass}
            value={name}
            placeholder="B, Main, Flat…"
            onChange={(e) => setName(e.target.value)}
            autoFocus={focusOnOpen}
            required
          />
        </Field>
        {!isNew && cannotRemove && <p className="text-sm text-ink-500">{cannotRemove}</p>}
      </div>
    </Sheet>
  );
}
