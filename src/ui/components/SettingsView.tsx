/** Admin: household settings, plus the escape hatches. */

import { useState } from 'react';
import { localDate } from '../../domain/dates';
import { NEAR_ENOUGH_CENTS } from '../../domain/calc';
import { currencySign, formatMoney, isCentsCurrency, moneyStyle, type MoneyStyle, parseAmount, toDecimal } from '../../domain/money';
import type { Settings } from '../../domain/types';
import { isLocal } from '../../storage';
import { encodeBase64 } from '../../storage/fileChunks';
import { snapshotJson } from '../../storage/snapshot';
import type { Household } from '../useHousehold';
import BillKindsCard from './BillKindsCard';
import BillNamesCard from './BillNamesCard';
import HousesCard from './HousesCard';
import { Banner, Button, Card, DownloadIcon, Field, formatDate, inputClass } from './primitives';

const REGIONS = [
  { id: 'nz', label: 'New Zealand', locale: 'en-NZ', currency: 'NZD', currencySymbol: '$' },
  { id: 'au', label: 'Australia', locale: 'en-AU', currency: 'AUD', currencySymbol: '$' },
  { id: 'gb', label: 'United Kingdom', locale: 'en-GB', currency: 'GBP', currencySymbol: '£' },
  { id: 'ie', label: 'Ireland', locale: 'en-IE', currency: 'EUR', currencySymbol: '€' },
  { id: 'us', label: 'United States', locale: 'en-US', currency: 'USD', currencySymbol: '$' },
  { id: 'ca', label: 'Canada', locale: 'en-CA', currency: 'CAD', currencySymbol: '$' },
  { id: 'sg', label: 'Singapore', locale: 'en-SG', currency: 'SGD', currencySymbol: '$' },
  { id: 'in', label: 'India', locale: 'en-IN', currency: 'INR', currencySymbol: '₹' },
] as const;
const CUSTOM = 'custom';

const CURRENCIES = Intl.supportedValuesOf('currency').filter(isCentsCurrency);

function example(locale: string, style: MoneyStyle): string {
  try {
    return `${formatMoney(123450, style)}, ${formatDate('2026-08-31', locale)}`;
  } catch {
    return 'Not a language code the browser knows';
  }
}

function regionOf(settings: Settings): string {
  return (
    REGIONS.find(
      (r) => r.locale === settings.locale && (settings.currency ? r.currency === settings.currency : r.currencySymbol === settings.currencySymbol),
    )?.id ?? CUSTOM
  );
}

function withCurrency(locale: string, currency: string): Partial<Settings> {
  let currencySymbol = currency;
  try {
    currencySymbol = currencySign({ locale, currency });
  } catch {
  }
  return { locale, currency, currencySymbol };
}

export default function SettingsView({ household }: { household: Household }) {
  const { data, backend } = household;
  const [settings, setSettings] = useState<Settings>(data.settings);
  const [saved, setSaved] = useState(false);
  const region = regionOf(settings);
  const [nearEnough, setNearEnough] = useState(toDecimal(settings.nearEnoughCents ?? NEAR_ENOUGH_CENTS));
  const [custom, setCustom] = useState(region === CUSTOM);
  const ownFields = (s: Settings) => JSON.stringify({ ...s, billKinds: undefined });
  const changed = ownFields(settings) !== ownFields(data.settings);

  const patch = (next: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...next }));
    setSaved(false);
  };

  const save = async () => {
    await backend?.saveSettings({ ...settings, billKinds: data.settings.billKinds });
    setSaved(true);
  };

  const [exporting, setExporting] = useState(false);
  const [unreadable, setUnreadable] = useState(0);

  const exportJson = async () => {
    if (!backend) return;
    setExporting(true);
    const files: Record<string, string> = {};
    let failed = 0;
    for (const attachment of data.attachments) {
      try {
        const blob = await backend.readAttachment(attachment.id);
        files[attachment.id] = encodeBase64(new Uint8Array(await blob.arrayBuffer()));
      } catch {
        failed++;
      }
    }
    setUnreadable(failed);
    setExporting(false);

    const blob = new Blob([snapshotJson(data, files)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pavshare-${localDate()}.json`;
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
              placeholder="Landlord"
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
                if (chosen) {
                  patch({ locale: chosen.locale, currency: chosen.currency, currencySymbol: chosen.currencySymbol });
                }
              }}
            >
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}: {example(r.locale, { locale: r.locale, currency: r.currency })}
                </option>
              ))}
              <option value={CUSTOM}>Something else…</option>
            </select>
          </Field>
          {custom && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Currency">
                <select
                  className={inputClass}
                  value={settings.currency ?? ''}
                  onChange={(e) => patch(withCurrency(settings.locale, e.target.value))}
                >
                  {!settings.currency && <option value="">{settings.currencySymbol}</option>}
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Language code" hint={example(settings.locale, moneyStyle(settings))}>
                <input
                  className={inputClass}
                  value={settings.locale}
                  placeholder="en-NZ"
                  onChange={(e) =>
                    patch(settings.currency ? withCurrency(e.target.value, settings.currency) : { locale: e.target.value })
                  }
                />
              </Field>
            </div>
          )}
          <Field
            label="Counts as paid when short by up to"
            hint={`People round: ${formatMoney(5019, moneyStyle(settings))} often goes as ${formatMoney(5000, moneyStyle(settings))}. Set 0 to need every cent. What is short still shows.`}
          >
            <input
              className={`${inputClass} max-w-40`}
              inputMode="decimal"
              value={nearEnough}
              onChange={(e) => {
                setNearEnough(e.target.value);
                patch({ nearEnoughCents: Math.max(0, parseAmount(e.target.value)) });
              }}
            />
          </Field>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-ink-100 px-4 py-3 sm:px-5">
          {saved && !changed && <span className="text-sm text-ink-500">Saved.</span>}
          <Button variant="primary" onClick={() => void save()} disabled={!changed}>
            Save changes
          </Button>
        </div>
      </Card>

      {household.access.manageAdmins && <HousesCard household={household} />}

      <BillKindsCard household={household} />

      <BillNamesCard household={household} />

      <Card title="Your data" subtitle="Everything in the app, as one file, for safe keeping.">
        <div className="space-y-3 px-4 py-4 sm:px-5">
          <Button onClick={() => void exportJson()} disabled={exporting || !backend}>
            <DownloadIcon className="size-4" />
            {exporting ? 'Preparing the copy…' : 'Download a copy'}
          </Button>
          {unreadable > 0 && (
            <Banner tone="warn">
              {unreadable === 1 ? '1 file' : `${unreadable} files`} could not be read, so the copy
              has only {unreadable === 1 ? 'its name' : 'their names'}.
            </Banner>
          )}

          {isLocal(backend) && backend.kind === 'sandbox' && (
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
          {isLocal(backend) && backend.kind === 'demo' && (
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
