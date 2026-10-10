/** Admin: household settings, plus the escape hatches. */

import { useState } from 'react';
import { formatMoney } from '../../domain/money';
import type { Settings } from '../../domain/types';
import { DemoBackend } from '../../storage';
import type { Household } from '../useHousehold';
import { Banner, Button, Card, DownloadIcon, Field, formatDate, inputClass } from './primitives';

const REGIONS = [
  { id: 'nz', label: 'New Zealand', locale: 'en-NZ', currencySymbol: '$' },
  { id: 'au', label: 'Australia', locale: 'en-AU', currencySymbol: '$' },
  { id: 'gb', label: 'United Kingdom', locale: 'en-GB', currencySymbol: '£' },
  { id: 'ie', label: 'Ireland', locale: 'en-IE', currencySymbol: '€' },
  { id: 'us', label: 'United States', locale: 'en-US', currencySymbol: '$' },
  { id: 'ca', label: 'Canada', locale: 'en-CA', currencySymbol: '$' },
] as const;
const CUSTOM = 'custom';

function example(locale: string, symbol: string): string {
  return `${formatMoney(123450, symbol)}, ${formatDate('2026-08-31', locale)}`;
}

export default function SettingsView({ household }: { household: Household }) {
  const { data, backend } = household;
  const [settings, setSettings] = useState<Settings>(data.settings);
  const [saved, setSaved] = useState(false);
  const region =
    REGIONS.find((r) => r.locale === settings.locale && r.currencySymbol === settings.currencySymbol)
      ?.id ?? CUSTOM;
  const [custom, setCustom] = useState(region === CUSTOM);
  const changed = JSON.stringify(settings) !== JSON.stringify(data.settings);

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
      <Card title="Household">
        <div className="space-y-4 px-4 py-4 sm:px-5">
          <Field label="Name">
            <input
              className={inputClass}
              value={settings.householdName}
              onChange={(e) => patch({ householdName: e.target.value })}
            />
          </Field>
          <Field
            label="How to pay"
            hint="On everyone's bill, unless whoever collects it has set their own."
          >
            <textarea
              className={`${inputClass} min-h-20`}
              value={settings.payTo}
              placeholder="Bank account, and the reference to use"
              onChange={(e) => patch({ payTo: e.target.value })}
            />
          </Field>
          <Field label="Landlord" hint="Who the bills are paid on to. Filled in when you record paying one.">
            <input
              className={inputClass}
              value={settings.landlord ?? ''}
              placeholder="Example Property"
              onChange={(e) => patch({ landlord: e.target.value || undefined })}
            />
          </Field>
          <Field label="Region" hint="How money and dates are written.">
            <select
              className={inputClass}
              value={custom ? CUSTOM : region}
              onChange={(e) => {
                const chosen = REGIONS.find((r) => r.id === e.target.value);
                setCustom(!chosen);
                if (chosen) patch({ locale: chosen.locale, currencySymbol: chosen.currencySymbol });
              }}
            >
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}: {example(r.locale, r.currencySymbol)}
                </option>
              ))}
              <option value={CUSTOM}>Something else…</option>
            </select>
          </Field>
          {custom && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Currency symbol">
                <input
                  className={inputClass}
                  value={settings.currencySymbol}
                  onChange={(e) => patch({ currencySymbol: e.target.value })}
                />
              </Field>
              <Field label="Language code" hint={example(settings.locale, settings.currencySymbol)}>
                <input
                  className={inputClass}
                  value={settings.locale}
                  placeholder="en-NZ"
                  onChange={(e) => patch({ locale: e.target.value })}
                />
              </Field>
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-ink-100 px-4 py-3 sm:px-5">
          {saved && !changed && <span className="text-sm text-ink-500">Saved.</span>}
          <Button variant="primary" onClick={() => void save()} disabled={!changed}>
            Save changes
          </Button>
        </div>
      </Card>

      <Card title="Your data" subtitle="Everything in the app, as one file, for safe keeping.">
        <div className="space-y-3 px-4 py-4 sm:px-5">
          <Button onClick={exportJson}>
            <DownloadIcon className="size-4" />
            Download a copy
          </Button>

          {backend instanceof DemoBackend && backend.local === 'sandbox' && (
            <>
              <Banner tone="info">
                A copy of the live data, in this browser only. Nothing here reaches the live app.
              </Banner>
              <Button
                variant="danger"
                onClick={() => {
                  if (confirm('Undo everything tried in the sandbox, back to the copy as it was loaded?')) {
                    backend.reset();
                  }
                }}
              >
                Reset to the copy
              </Button>
            </>
          )}
          {backend instanceof DemoBackend && backend.local === 'demo' && (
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
