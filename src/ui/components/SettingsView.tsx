/** Admin: household settings, plus the escape hatches. */

import { useState } from 'react';
import type { Settings } from '../../domain/types';
import { DemoBackend } from '../../storage';
import type { Household } from '../useHousehold';
import { Banner, Button, Card, DownloadIcon, Field, inputClass } from './primitives';

export default function SettingsView({ household }: { household: Household }) {
  const { data, backend } = household;
  const [settings, setSettings] = useState<Settings>(data.settings);
  const [saved, setSaved] = useState(false);

  const patch = (next: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...next }));
    setSaved(false);
  };

  const save = async () => {
    await backend?.saveSettings(settings);
    setSaved(true);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bill-split-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <Card
        title="Household"
        actions={
          <Button variant="primary" onClick={() => void save()}>
            {saved ? 'Saved' : 'Save changes'}
          </Button>
        }
      >
        <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
          <Field label="Household name">
            <input
              className={inputClass}
              value={settings.householdName}
              onChange={(e) => patch({ householdName: e.target.value })}
            />
          </Field>
          <Field label="Currency symbol">
            <input
              className={inputClass}
              value={settings.currencySymbol}
              onChange={(e) => patch({ currencySymbol: e.target.value })}
            />
          </Field>
          <Field label="Date and number format" hint="e.g. en-NZ, en-GB, en-US">
            <input
              className={inputClass}
              value={settings.locale}
              onChange={(e) => patch({ locale: e.target.value })}
            />
          </Field>
          <Field
            label="How to pay"
            className="sm:col-span-2"
            hint="Shown on everyone's statement. Bank account, reference to use, and so on."
          >
            <textarea
              className={`${inputClass} min-h-20`}
              value={settings.payTo}
              onChange={(e) => patch({ payTo: e.target.value })}
            />
          </Field>
        </div>
      </Card>

      <Card title="Houses" subtitle="The two households that share these bills.">
        <ul className="divide-y divide-ink-100">
          {data.houses.map((house) => {
            const rooms = data.rooms.filter((r) => r.houseId === house.id);
            const people = rooms.reduce((a, r) => a + r.persons, 0);
            return (
              <li key={house.id} className="px-4 py-3 text-sm sm:px-5">
                <span className="font-semibold text-ink-900">House {house.name}</span>
                <span className="ml-2 text-xs text-ink-500">
                  {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}, {people}{' '}
                  {people === 1 ? 'person' : 'people'}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Your data" subtitle="It is yours. Take a copy whenever you like.">
        <div className="space-y-3 px-4 py-4 sm:px-5">
          <Button onClick={exportJson}>
            <DownloadIcon className="size-4" />
            Everything as JSON
          </Button>

          {backend instanceof DemoBackend && (
            <>
              <Banner tone="warn">
                Demo data lives in this browser only. Clearing your site data erases it.
              </Banner>
              <Button
                variant="danger"
                onClick={() => {
                  if (confirm('Wipe the demo data and start again from the example household?')) {
                    backend.reset();
                  }
                }}
              >
                Reset demo data
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
