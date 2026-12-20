/** Importing a bill. */

import { useState } from 'react';
import { daysBetween } from '../../domain/calc';
import { localDate } from '../../domain/dates';
import { currencySign, formatMoney, moneyStyle, parseAmount, toDecimal } from '../../domain/money';
import type { BillNames, BillPeriod, Charge } from '../../domain/types';
import { extractText, isImage, isPdf } from '../../import/extractText';
import { billWordOf, lineNameOf, renamedWord, withBillWord, withLineName } from '../../domain/billNames';
import {
  parseBill,
  readerOf,
  suggestPeriod,
  type ParsedBill,
  type PeriodSuggestion,
} from '../../import/parseBill';
import { newId } from '../../storage';
import { billFileName } from '../../storage/fileChunks';
import type { Household } from '../useHousehold';
import { DocumentIcon } from './icons';
import { Badge, Banner, Button, Field, formatDate, formatDateRange, inputClass } from './primitives';
import Sheet from './Sheet';

interface Draft {
  key: string;
  include: boolean;
  label: string;
  readAs: string;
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
  onDone,
  onEnterByHand,
}: {
  household: Household;
  period: BillPeriod | null;
  onCancel: () => void;
  onDone: (periodId: string) => void;
  onEnterByHand?: () => void;
}) {
  const { data, backend, auth, myRoomId } = household;
  const symbol = moneyStyle(data.settings);
  const locale = data.settings.locale;
  const homeHouse = data.rooms.find((r) => r.id === myRoomId)?.houseId ?? data.houses[0]?.id ?? '';
  const otherHouses = data.houses.map((h) => h.id).filter((id) => id !== homeHouse);

  const [status, setStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bill, setBill] = useState<ParsedBill | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<File | null>(null);
  const [keepFile, setKeepFile] = useState(true);
  const [details, setDetails] = useState<PeriodSuggestion | null>(null);
  const [applyDetails, setApplyDetails] = useState(true);
  const [suggested, setSuggested] = useState<{ label: string; word: string } | null>(null);
  const [remembered, setRemembered] = useState<Set<string>>(new Set());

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
      const reader = readerOf(parsed);
      const names = data.settings.billNames;
      const word = reader ? billWordOf(names, reader.id, reader.billWord) : undefined;
      const suggestion = suggestPeriod(parsed, locale, word);
      setBill(parsed);
      setDetails(suggestion);
      setSuggested(word ? { label: suggestion.label, word } : null);
      setRemembered(new Set());
      setApplyDetails(!period || period.charges.length === 0);
      setDrafts(
        parsed.charges.map((charge, i) => ({
          key: `${i}`,
          include: true,
          label: reader ? lineNameOf(names, reader.id, charge.label) : charge.label,
          readAs: charge.label,
          amount: toDecimal(charge.amountCents),
          shared: charge.suggestShared,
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

  const patchDetails = (patch: Partial<PeriodSuggestion>) =>
    setDetails((current) => (current ? { ...current, ...patch } : current));

  const confirm = async () => {
    if (!bill || !backend) return;
    setBusy(true);
    try {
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
          houseIds: d.shared ? [homeHouse, ...otherHouses] : [homeHouse],
          basis: 'perPerson',
          collect: true,
        }));

      const now = new Date().toISOString();
      const target: BillPeriod = period ?? {
        id: newId('period'),
        label: details?.label.trim() || 'New bill',
        startDate: details?.startDate ?? localDate(),
        endDate: details?.endDate ?? localDate(),
        daysInPeriod: details?.daysInPeriod ?? 0,
        status: 'draft',
        charges: [],
        occupancy: {},
        collectorUid: auth.user?.uid,
        createdAt: now,
        updatedAt: now,
      };

      const dated =
        applyDetails && details
          ? {
              ...target,
              label: details.label.trim() || target.label,
              startDate: details.startDate,
              endDate: details.endDate,
              daysInPeriod: daysBetween(details.startDate, details.endDate),
              dueDate: details.dueDate ?? target.dueDate,
              issueDate: details.issueDate ?? target.issueDate,
            }
          : target;

      const next: BillPeriod = {
        ...dated,
        charges: [...dated.charges, ...charges],
        updatedAt: now,
      };

      if (keepFile && source) {
        try {
          const taken = data.attachments
            .filter((a) => a.periodId === next.id)
            .map((a) => a.name);
          const named = new File([source], billFileName(next.label, source.name, taken), {
            type: source.type,
          });
          await backend.addAttachment(next.id, named);
        } catch (err) {
          setError((err as Error)?.message ?? 'Could not keep the file.');
          return;
        }
      }

      await backend.savePeriod(next);
      onDone(next.id);
    } finally {
      setBusy(false);
    }
  };

  const reader = bill ? readerOf(bill) : undefined;
  const billNames = data.settings.billNames;
  const canRemember = !!reader && !!backend && household.access.runBills;
  const remember = async (key: string, next: BillNames[]) => {
    await backend?.saveSettings({ ...data.settings, billNames: next });
    setRemembered((done) => new Set(done).add(key));
  };
  const newWord =
    canRemember && suggested && details ? renamedWord(suggested.label, details.label, suggested.word) : undefined;
  const wordNow = reader ? billWordOf(billNames, reader.id, reader.billWord) : '';

  const selectedTotal = drafts
    .filter((d) => d.include)
    .reduce((a, d) => a + parseAmount(d.amount), 0);

  const clash =
    !period && details
      ? data.periods.find(
          (p) => p.label.trim().toLowerCase() === details.label.trim().toLowerCase(),
        )
      : undefined;

  return (
    <Sheet
      onClose={busy ? undefined : onCancel}
      width="2xl"
      header={
        <>
          <div>
            <h2 className="text-lg font-semibold leading-snug text-ink-900">
              {period ? 'Import a bill' : 'Add a bill'}
            </h2>
            <p className="text-xs text-ink-500">
              {period ? `Into ${period.label}` : 'The bill sets the name and the dates.'}
            </p>
          </div>
          <Button onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!bill && (
          <>
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ink-200 px-6 py-10 text-center transition focus-within:border-ink-900 focus-within:ring-4 focus-within:ring-ink-900/10 hover:border-ink-400 hover:bg-ink-50">
              <span className="mb-1 inline-flex size-14 items-center justify-center rounded-2xl bg-night text-wall">
                <DocumentIcon className="size-7" />
              </span>
              <span className="text-balance font-display text-base font-semibold text-ink-900">
                Choose the bill: a PDF or a screenshot
              </span>
              <span className="text-xs text-ink-500">
                Kept with the bill, so anyone can check it later.
              </span>
              <input
                type="file"
                className="sr-only"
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
              Mercury, Watercare and water statements are read in full.
              For others, you pick from the amounts found.
            </p>

            {onEnterByHand && !busy && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={onEnterByHand}
                  className="text-sm font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
                >
                  No file? Enter it by hand
                </button>
              </div>
            )}
          </>
        )}

        {error && <Banner tone="error">{error}</Banner>}

        {bill && (
          <>
            <div className="rounded-xl bg-ink-50 px-4 py-3 text-sm">
              <div className="font-medium text-ink-900">{bill.supplierName}</div>
              <div className="mt-0.5 text-xs text-ink-500">
                {bill.reference && `Invoice #${bill.reference}`}
                {bill.dueDate && ` · due ${formatDate(bill.dueDate, locale)}`}
                {bill.statedTotalCents != null &&
                  ` · invoice total ${formatMoney(bill.statedTotalCents, symbol)}`}
              </div>
            </div>

            {bill.notes.map((note) => (
              <Banner key={note} tone="warn">
                {note}
              </Banner>
            ))}

            {details && (
              <div className="rounded-xl border border-ink-200 px-4 py-3.5">
                <label className="flex items-start gap-2.5 text-sm text-ink-800">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-ink-900"
                    checked={applyDetails}
                    onChange={(e) => setApplyDetails(e.target.checked)}
                    disabled={!period}
                  />
                  <span className="font-medium">
                    {period ? "Set this period's name and dates from the bill" : 'The new period'}
                  </span>
                </label>

                {applyDetails && (
                  <>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label="Name" className="sm:col-span-2">
                        <input
                          className={inputClass}
                          value={details.label}
                          onChange={(e) => patchDetails({ label: e.target.value })}
                        />
                      </Field>
                      <Field label="From">
                        <input
                          className={inputClass}
                          type="date"
                          value={details.startDate}
                          onChange={(e) => patchDetails({ startDate: e.target.value })}
                        />
                      </Field>
                      <Field label="To">
                        <input
                          className={inputClass}
                          type="date"
                          value={details.endDate}
                          onChange={(e) => patchDetails({ endDate: e.target.value })}
                        />
                      </Field>
                      <Field label="Invoice date">
                        <input
                          className={inputClass}
                          type="date"
                          value={details.issueDate ?? ''}
                          onChange={(e) =>
                            patchDetails({ issueDate: e.target.value || undefined })
                          }
                        />
                      </Field>
                      <Field
                        label="Payment due"
                        hint="Read off the invoice. All of this can be changed afterwards."
                      >
                        <input
                          className={inputClass}
                          type="date"
                          value={details.dueDate ?? ''}
                          onChange={(e) => patchDetails({ dueDate: e.target.value || undefined })}
                        />
                      </Field>
                    </div>

                    {reader && newWord && newWord.toLowerCase() !== wordNow.toLowerCase() ? (
                      <RememberButton
                        onClick={() => void remember('bill', withBillWord(billNames, reader.id, newWord, reader.billWord))}
                      >
                        Call new {reader.name} bills “{newWord}”
                      </RememberButton>
                    ) : (
                      reader &&
                      remembered.has('bill') && (
                        <Remembered>
                          New {reader.name} bills will be called “{wordNow}”.
                        </Remembered>
                      )
                    )}

                    {clash && (
                      <div className="mt-3">
                        <Banner tone="warn">
                          There is already a period called <strong>{clash.label}</strong>. Check
                          you are not entering this bill twice.
                        </Banner>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="space-y-3">
              {drafts.map((draft) => (
                <div
                  key={draft.key}
                  className={`rounded-xl border px-4 py-3 transition ${
                    draft.include
                      ? 'border-ink-200 bg-white'
                      : 'border-ink-100 bg-ink-50 opacity-60'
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
                      <Field label={`Amount (${currencySign(symbol)})`}>
                        <input
                          className={inputClass}
                          inputMode="decimal"
                          value={draft.amount}
                          onChange={(e) => update(draft.key, { amount: e.target.value })}
                        />
                      </Field>
                    </div>
                  </div>

                  {reader && canRemember && draft.label.trim() &&
                  draft.label.trim().toLowerCase() !== lineNameOf(billNames, reader.id, draft.readAs).toLowerCase() ? (
                    <div className="pl-7">
                      <RememberButton
                        onClick={() =>
                          void remember(draft.key, withLineName(billNames, reader.id, draft.readAs, draft.label.trim()))
                        }
                      >
                        Call it “{draft.label.trim()}” on new {reader.name} bills
                      </RememberButton>
                    </div>
                  ) : (
                    reader &&
                    remembered.has(draft.key) && (
                      <div className="pl-7">
                        <Remembered>
                          New {reader.name} bills will say “{lineNameOf(billNames, reader.id, draft.readAs)}”.
                        </Remembered>
                      </div>
                    )
                  )}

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
                      {draft.shared
                        ? `Shared with ${otherHouses.map((h) => data.houses.find((x) => x.id === h)?.name ?? h).join(' & ')}`
                        : `House ${data.houses.find((x) => x.id === homeHouse)?.name ?? homeHouse} only`}
                    </button>
                    {draft.coversFrom && draft.coversTo && (
                      <span className="text-xs text-ink-500">
                        covers {formatDateRange(draft.coversFrom, draft.coversTo, locale)} ({draft.daysCovered}{' '}
                        days)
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
                across {drafts.filter((d) => d.include).length}{' '}
                {drafts.filter((d) => d.include).length === 1 ? 'charge' : 'charges'}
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
                  {busy ? 'Adding…' : period ? 'Add these charges' : 'Add this bill'}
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
    </Sheet>
  );
}

function RememberButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2 text-left text-sm font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
    >
      {children}
    </button>
  );
}

function Remembered({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-sm text-ink-500">{children}</p>;
}
