/** Importing a bill. */

import { useState } from 'react';
import { formatMoney, parseAmount, toDecimal } from '../../domain/money';
import { HOUSE_A } from '../../domain/seed';
import type { BillPeriod, Charge } from '../../domain/types';
import { extractText, isImage, isPdf } from '../../import/extractText';
import { parseBill, type ParsedBill } from '../../import/parseBill';
import { newId } from '../../storage';
import type { Household } from '../useHousehold';
import { Badge, Banner, Button, Field, formatDate, inputClass } from './primitives';

interface Draft {
  key: string;
  include: boolean;
  label: string;
  amount: string;
  shared: boolean;
  coversFrom?: string;
  coversTo?: string;
  daysCovered?: number;
  quantity?: number;
  unit?: string;
  unitRateCents?: number;
  lowConfidence: boolean;
}

export default function ImportDialog({
  household,
  period,
  onCancel,
  onImport,
}: {
  household: Household;
  period: BillPeriod;
  onCancel: () => void;
  onImport: (charges: Charge[]) => Promise<void>;
}) {
  const { data, backend } = household;
  const symbol = data.settings.currencySymbol;
  const otherHouses = data.houses.map((h) => h.id).filter((id) => id !== HOUSE_A);

  const [status, setStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bill, setBill] = useState<ParsedBill | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<File | null>(null);
  const [keepFile, setKeepFile] = useState(true);

  const handleFile = async (file: File) => {
    setError(null);
    setBill(null);
    setDrafts([]);
    setSource(file);
    if (!isPdf(file) && !isImage(file)) {
      setError('Please choose a PDF or an image of the bill.');
      return;
    }
    setBusy(true);
    try {
      const extracted = await extractText(file, (message, ratio) => {
        setStatus(message);
        setProgress(ratio ?? null);
      });
      const parsed = parseBill(extracted.text);
      setBill(parsed);
      setDrafts(
        parsed.charges.map((charge, i) => ({
          key: `${i}`,
          include: true,
          label: charge.label,
          amount: toDecimal(charge.amountCents),
          shared: charge.suggestSharedWithB,
          coversFrom: charge.coversFrom,
          coversTo: charge.coversTo,
          daysCovered: charge.daysCovered,
          quantity: charge.quantity,
          unit: charge.unit,
          unitRateCents: charge.unitRateCents,
          lowConfidence: charge.confidence === 'low',
        })),
      );
      if (parsed.charges.length === 0) {
        setError('No charges could be read from that file. Add them by hand instead.');
      }
    } catch (err) {
      setError((err as Error)?.message ?? 'Could not read that file.');
    } finally {
      setBusy(false);
      setStatus(null);
      setProgress(null);
    }
  };

  const update = (key: string, patch: Partial<Draft>) =>
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const confirm = async () => {
    if (!bill) return;
    setBusy(true);
    try {
      if (keepFile && source && backend) {
        try {
          await backend.addAttachment(period.id, source);
        } catch (err) {
          setError((err as Error)?.message ?? 'Could not keep the file.');
          return;
        }
      }
      const charges: Charge[] = drafts
        .filter((d) => d.include && parseAmount(d.amount) !== 0)
        .map((d) => ({
          id: newId('charge'),
          label: d.label.trim() || 'Charge',
          source: bill.supplierName,
          reference: bill.reference,
          amountCents: parseAmount(d.amount),
          coversFrom: d.coversFrom,
          coversTo: d.coversTo,
          daysCovered: d.daysCovered,
          quantity: d.quantity,
          unit: d.unit,
          unitRateCents: d.unitRateCents,
          dueDate: bill.dueDate,
          houseIds: d.shared ? [HOUSE_A, ...otherHouses] : [HOUSE_A],
          basis: 'perPerson',
          collect: true,
        }));
      await onImport(charges);
    } finally {
      setBusy(false);
    }
  };

  const selectedTotal = drafts
    .filter((d) => d.include)
    .reduce((a, d) => a + parseAmount(d.amount), 0);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center overflow-y-auto bg-ink-900/40 sm:items-start sm:p-4">
      <div className="w-full max-w-2xl rounded-t-2xl bg-white shadow-xl sm:my-6 sm:rounded-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 rounded-t-2xl border-b border-ink-100 bg-white px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-ink-900">Import a bill</h2>
            <p className="text-xs text-ink-500">Into {period.label}.</p>
          </div>
          <Button onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        </header>

        <div
          className="space-y-4 px-5 py-5"
          style={{ paddingBottom: 'calc(var(--sab) + 1.25rem)' }}
        >
          {!bill && (
            <>
              <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ink-200 px-6 py-10 text-center transition hover:border-ink-400 hover:bg-ink-50">
                <span className="text-3xl">📄</span>
                <span className="text-sm font-medium text-ink-800">
                  Choose the bill — PDF or screenshot
                </span>
                <span className="text-xs text-ink-500">
                  Read on your device, and kept with the bill so anyone can check it later.
                </span>
                <input
                  type="file"
                  className="hidden"
                  accept="application/pdf,image/*"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                  }}
                />
              </label>

              {busy && (
                <div className="space-y-2">
                  <p className="text-sm text-ink-600">{status ?? 'Working…'}</p>
                  <div className="h-1.5 overflow-hidden rounded-full bg-ink-100">
                    <div
                      className="h-full rounded-full bg-ink-900 transition-all"
                      style={{ width: `${Math.round((progress ?? 0.3) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              <p className="text-xs text-ink-500">
                Mercury power bills and water statements are read in full,
                including the separate billing window each line covers. Other bills fall back to
                listing the amounts found on the page.
              </p>
            </>
          )}

          {error && <Banner tone="error">{error}</Banner>}

          {bill && (
            <>
              <div className="rounded-xl bg-ink-50 px-4 py-3 text-sm">
                <div className="font-medium text-ink-900">{bill.supplierName}</div>
                <div className="mt-0.5 text-xs text-ink-500">
                  {bill.reference && `Invoice #${bill.reference}`}
                  {bill.dueDate && ` · due ${formatDate(bill.dueDate, data.settings.locale)}`}
                  {bill.statedTotalCents != null &&
                    ` · invoice total ${formatMoney(bill.statedTotalCents, symbol)}`}
                </div>
              </div>

              {bill.notes.map((note) => (
                <Banner key={note} tone="warn">
                  {note}
                </Banner>
              ))}

              <div className="space-y-3">
                {drafts.map((draft) => (
                  <div
                    key={draft.key}
                    className={`rounded-xl border px-4 py-3 transition ${
                      draft.include ? 'border-ink-200 bg-white' : 'border-ink-100 bg-ink-50 opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        className="mt-2.5 size-4 shrink-0 accent-ink-900"
                        checked={draft.include}
                        onChange={(e) => update(draft.key, { include: e.target.checked })}
                      />
                      <div className="grid flex-1 gap-2 sm:grid-cols-[1fr_8rem]">
                        <Field label="Charge">
                          <input
                            className={inputClass}
                            value={draft.label}
                            onChange={(e) => update(draft.key, { label: e.target.value })}
                          />
                        </Field>
                        <Field label={`Amount (${symbol})`}>
                          <input
                            className={inputClass}
                            inputMode="decimal"
                            value={draft.amount}
                            onChange={(e) => update(draft.key, { amount: e.target.value })}
                          />
                        </Field>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2 pl-7">
                      <button
                        type="button"
                        onClick={() => update(draft.key, { shared: !draft.shared })}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          draft.shared
                            ? 'border-sky-300 bg-sky-50 text-sky-800'
                            : 'border-ink-200 bg-white text-ink-600'
                        }`}
                      >
                        {draft.shared ? 'Shared with B' : 'House A only'}
                      </button>
                      {draft.coversFrom && draft.coversTo && (
                        <span className="text-xs text-ink-500">
                          covers {formatDate(draft.coversFrom, data.settings.locale)} –{' '}
                          {formatDate(draft.coversTo, data.settings.locale)} ({draft.daysCovered}d)
                        </span>
                      )}
                      {draft.quantity != null && (
                        <span className="text-xs text-ink-400">
                          {draft.quantity} {draft.unit}
                        </span>
                      )}
                      {draft.lowConfidence && <Badge tone="amber">check this one</Badge>}
                    </div>
                  </div>
                ))}
              </div>

              {source && (
                <label className="flex items-start gap-2.5 border-t border-ink-100 pt-4 text-sm text-ink-700">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-ink-900"
                    checked={keepFile}
                    onChange={(e) => setKeepFile(e.target.checked)}
                  />
                  <span>
                    Keep <span className="font-medium text-ink-900">{source.name}</span> with this
                    bill, so the whole house can check the charges against it.
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
                <span className="text-sm text-ink-600">
                  Adding{' '}
                  <span className="font-semibold tabular text-ink-900">
                    {formatMoney(selectedTotal, symbol)}
                  </span>{' '}
                  across {drafts.filter((d) => d.include).length} charges
                </span>
                <div className="flex gap-2">
                  <Button onClick={() => setBill(null)} disabled={busy}>
                    Choose another file
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => void confirm()}
                    disabled={busy || drafts.every((d) => !d.include)}
                  >
                    {busy ? 'Adding…' : 'Add these charges'}
                  </Button>
                </div>
              </div>

              {bill.statedTotalCents != null && selectedTotal !== bill.statedTotalCents && (
                <Banner tone="warn">
                  Your selection comes to {formatMoney(selectedTotal, symbol)}, but the invoice
                  total is {formatMoney(bill.statedTotalCents, symbol)}. That is fine if you are
                  leaving something out on purpose.
                </Banner>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
