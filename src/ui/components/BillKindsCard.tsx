/** Settings: the household's kinds of bill, each with a colour and an icon. */

import { useMemo, useState } from 'react';
import {
  freshColor,
  inkOn,
  KIND_COLORS,
  KIND_ICONS,
  suggestKinds,
  type KindSuggestion,
} from '../../domain/billKinds';
import type { BillColor, BillIcon, BillKind } from '../../domain/types';
import { newId } from '../../storage';
import type { Household } from '../useHousehold';
import { CheckIcon, ChevronRightIcon, PlusIcon } from './icons';
import { Button, Card, Field, inputClass } from './primitives';
import Sheet, { focusOnOpen } from './Sheet';
import { BillMark, KindIcon } from './utilityColors';

function billCount(count: number): string {
  return count === 1 ? '1 bill' : `${count} bills`;
}

export default function BillKindsCard({ household }: { household: Household }) {
  const { data, backend, lookOf } = household;
  const kinds = data.settings.billKinds ?? [];
  const [editing, setEditing] = useState<BillKind | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const period of data.periods) {
      const kind = lookOf(period).kind;
      if (kind) map.set(kind.id, (map.get(kind.id) ?? 0) + 1);
    }
    return map;
  }, [data.periods, lookOf]);
  const suggestions = useMemo(() => suggestKinds(data.periods, kinds), [data.periods, kinds]);

  const saveKinds = async (next: BillKind[]) => {
    await backend?.saveSettings({ ...data.settings, billKinds: next });
  };

  const add = (suggestion: KindSuggestion) =>
    void saveKinds([...kinds, { id: newId('kind'), name: suggestion.name, color: suggestion.color, icon: suggestion.icon }]);

  const startNew = () =>
    setEditing({
      id: newId('kind'),
      name: '',
      icon: 'other',
      color: freshColor('other', kinds.map((k) => k.color)),
    });

  return (
    <Card
      title="Kinds of bill"
      actions={
        <Button onClick={startNew}>
          <PlusIcon className="size-[18px]" />
          Add a kind
        </Button>
      }
    >
      {kinds.length > 0 && (
        <ul className="divide-y divide-ink-100">
          {kinds.map((kind) => (
            <li key={kind.id}>
              <button
                type="button"
                onClick={() => setEditing(kind)}
                className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink-50 sm:px-5"
              >
                <BillMark look={kind} />
                <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{kind.name}</span>
                <span className="shrink-0 text-xs text-ink-500">{billCount(counts.get(kind.id) ?? 0)}</span>
                <ChevronRightIcon className="size-[18px] text-ink-300 transition group-hover:text-ink-500" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {suggestions.length > 0 && (
        <div className={kinds.length > 0 ? 'border-t border-ink-100' : ''}>
          <p className="px-4 pt-3 text-xs font-medium text-ink-500 sm:px-5">Found in your bills</p>
          <ul className="divide-y divide-ink-100">
            {suggestions.map((suggestion) => (
              <li key={suggestion.name} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <BillMark look={suggestion} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink-900">{suggestion.name}</span>
                  <span className="block text-xs text-ink-500">{billCount(suggestion.bills)}</span>
                </span>
                <Button onClick={() => add(suggestion)}>Add</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {kinds.length === 0 && suggestions.length === 0 && (
        <p className="px-4 py-4 text-sm text-ink-500 sm:px-5">
          None yet. Until you add one, each bill wears the colour of what it is mostly for.
        </p>
      )}

      {editing && (
        <KindSheet
          kind={editing}
          others={kinds.filter((k) => k.id !== editing.id)}
          isNew={!kinds.some((k) => k.id === editing.id)}
          bills={counts.get(editing.id) ?? 0}
          onCancel={() => setEditing(null)}
          onSave={async (kind) => {
            const exists = kinds.some((k) => k.id === kind.id);
            await saveKinds(exists ? kinds.map((k) => (k.id === kind.id ? kind : k)) : [...kinds, kind]);
            setEditing(null);
          }}
          onDelete={async () => {
            await saveKinds(kinds.filter((k) => k.id !== editing.id));
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

function KindSheet({
  kind: initial,
  others,
  isNew,
  bills,
  onCancel,
  onSave,
  onDelete,
}: {
  kind: BillKind;
  others: BillKind[];
  isNew: boolean;
  bills: number;
  onCancel: () => void;
  onSave: (kind: BillKind) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [kind, setKind] = useState(initial);
  const [colorPicked, setColorPicked] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const sameColor = others.find((k) => k.color === kind.color);
  const name = kind.name.trim();
  const clash = others.find((k) => k.name.trim().toLowerCase() === name.toLowerCase());

  const chooseIcon = (icon: BillIcon) =>
    setKind((k) => ({
      ...k,
      icon,
      color: colorPicked ? k.color : freshColor(icon, others.map((o) => o.color)),
    }));
  const chooseColor = (color: BillColor) => {
    setColorPicked(true);
    setKind((k) => ({ ...k, color }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name || clash) return;
    setBusy(true);
    try {
      await onSave({ ...kind, name });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      onClose={busy ? undefined : onCancel}
      onSubmit={submit}
      header={
        <>
          <h2 className="flex min-w-0 items-center gap-2.5 text-lg font-semibold leading-snug text-ink-900">
            <BillMark look={kind} />
            <span className="truncate">{name || (isNew ? 'New kind of bill' : 'Kind of bill')}</span>
          </h2>
          <div className="flex gap-2">
            <Button onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy || !name || !!clash}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </>
      }
      footer={
        !isNew && (
          <Button
            variant="danger"
            className="w-full"
            disabled={busy}
            onClick={() => {
              const covered = bills > 0 ? ` Its ${billCount(bills)} go back to the colour of what they are for.` : '';
              if (confirm(`Delete ${initial.name}?${covered}`)) {
                setBusy(true);
                void onDelete().finally(() => setBusy(false));
              }
            }}
          >
            Delete this kind
          </Button>
        )
      }
    >
      <div className="space-y-5">
        <Field
          label="Name"
          hint={
            clash
              ? `There is a ${clash.name} already.`
              : 'Bills named like it are this kind: Power for "Power October 2026".'
          }
        >
          <input
            className={inputClass}
            value={kind.name}
            placeholder="Power, Water…"
            onChange={(e) => setKind((k) => ({ ...k, name: e.target.value }))}
            autoFocus={focusOnOpen}
            required
          />
        </Field>

        <div>
          <p id="kind-icon" className="mb-1.5 text-[13px] font-medium text-ink-700">
            What it is for
          </p>
          <div role="radiogroup" aria-labelledby="kind-icon" className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            {KIND_ICONS.map((option) => {
              const on = kind.icon === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => chooseIcon(option.id)}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] font-medium leading-tight transition ${
                    on
                      ? 'bg-ink-900 text-white'
                      : 'text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50 hover:text-ink-900'
                  }`}
                >
                  <KindIcon icon={option.id} className="size-5" />
                  {option.name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p id="kind-colour" className="mb-1.5 text-[13px] font-medium text-ink-700">
            Colour
          </p>
          <div role="radiogroup" aria-labelledby="kind-colour" className="flex flex-wrap gap-2">
            {KIND_COLORS.map((option) => {
              const on = kind.color === option.id;
              const wornBy = others.find((k) => k.color === option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={wornBy ? `${option.name}, worn by ${wornBy.name}` : option.name}
                  title={option.name}
                  onClick={() => chooseColor(option.id)}
                  className={`inline-flex size-11 items-center justify-center rounded-full transition active:scale-95 ${
                    on ? 'ring-2 ring-ink-900 ring-offset-2 ring-offset-white' : ''
                  }`}
                  style={{ backgroundColor: option.hex }}
                >
                  {on && (
                    <CheckIcon
                      className={`size-5 ${inkOn(option.hex) === 'dark' ? 'text-night' : 'text-snow'}`}
                      strokeWidth={2.5}
                    />
                  )}
                </button>
              );
            })}
          </div>
          {sameColor && (
            <p className="mt-2 text-xs leading-snug text-ink-500">
              {sameColor.name} has this colour too, so the two will look alike.
            </p>
          )}
        </div>
      </div>
    </Sheet>
  );
}
