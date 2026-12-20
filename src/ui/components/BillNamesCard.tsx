/** Settings: what the household calls each kind of bill the app reads, and its lines. */

import { useState } from 'react';
import { namesFor, withNames } from '../../domain/billNames';
import type { BillNames } from '../../domain/types';
import { READERS } from '../../import/bills';
import type { BillReader } from '../../import/parseBill';
import type { Household } from '../useHousehold';
import { ChevronRightIcon } from './icons';
import { Button, Card, Field, inputClass } from './primitives';
import Sheet from './Sheet';

function summary(names: BillNames | undefined): string {
  const renamed = names?.lines?.length ?? 0;
  const parts = [
    ...(names?.bill ? [`Called ${names.bill}`] : []),
    ...(renamed ? [renamed === 1 ? '1 line renamed' : `${renamed} lines renamed`] : []),
  ];
  return parts.length ? parts.join(' · ') : 'As on the bill';
}

export default function BillNamesCard({ household }: { household: Household }) {
  const { data, backend } = household;
  const all = data.settings.billNames;
  const [editing, setEditing] = useState<BillReader | null>(null);

  return (
    <Card title="Bills the app reads">
      <ul className="divide-y divide-ink-100">
        {READERS.map((reader) => (
          <li key={reader.id}>
            <button
              type="button"
              onClick={() => setEditing(reader)}
              className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-ink-50 sm:px-5"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink-900">{reader.name}</span>
                <span className="block truncate text-xs text-ink-500">{summary(namesFor(all, reader.id))}</span>
              </span>
              <ChevronRightIcon className="size-[18px] text-ink-300 transition group-hover:text-ink-500" />
            </button>
          </li>
        ))}
      </ul>

      {editing && (
        <NamesSheet
          reader={editing}
          names={namesFor(all, editing.id)}
          locale={data.settings.locale}
          onCancel={() => setEditing(null)}
          onSave={async (names) => {
            await backend?.saveSettings({ ...data.settings, billNames: withNames(all, names) });
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

function NamesSheet({
  reader,
  names,
  locale,
  onCancel,
  onSave,
}: {
  reader: BillReader;
  names: BillNames | undefined;
  locale: string;
  onCancel: () => void;
  onSave: (names: BillNames) => Promise<void>;
}) {
  const remembered = names?.lines ?? [];
  const lines = [
    ...reader.lines,
    ...remembered.map((line) => line.from).filter((from) => !reader.lines.some((l) => l.toLowerCase() === from.toLowerCase())),
  ];
  const [bill, setBill] = useState(names?.bill ?? '');
  const [words, setWords] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      lines.map((line) => [line, remembered.find((r) => r.from.toLowerCase() === line.toLowerCase())?.to ?? '']),
    ),
  );
  const [busy, setBusy] = useState(false);
  const month = new Date().toLocaleDateString(locale, { month: 'long', year: 'numeric' });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await onSave({
        reader: reader.id,
        bill,
        lines: lines.map((from) => ({ from, to: words[from] ?? '' })),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      onClose={busy ? undefined : onCancel}
      onSubmit={submit}
      header={<h2 className="truncate text-lg font-semibold leading-snug text-ink-900">{reader.name} bills</h2>}
      footer={
        <div className="flex gap-2">
          <Button className="ml-auto" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <p className="text-sm text-ink-600">New bills use these names. Bills already added keep theirs.</p>
        <Field label="Bill name" hint={`A new bill is called “${bill.trim() || reader.billWord} ${month}”.`}>
          <input
            className={inputClass}
            value={bill}
            placeholder={reader.billWord}
            onChange={(e) => setBill(e.target.value)}
          />
        </Field>

        <div className="space-y-3 border-t border-ink-100 pt-4">
          <p className="text-xs font-medium text-ink-500">Lines on the bill</p>
          {lines.map((line) => (
            <Field key={line} label={line}>
              <input
                className={inputClass}
                value={words[line] ?? ''}
                placeholder={line}
                onChange={(e) => setWords((current) => ({ ...current, [line]: e.target.value }))}
              />
            </Field>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
