/** Admin: everything about one billing period. */

import { useMemo, useRef, useState } from 'react';
import { billLooks } from '../../domain/billKinds';
import { daysBetween, occupancyFor } from '../../domain/calc';
import { localDateOf } from '../../domain/dates';
import { houseName, houseNames, whichHouses } from '../../domain/houses';
import { formatMoney, moneyStyle, parseAmount, toDecimal } from '../../domain/money';
import type { Attachment, BillPeriod, Charge } from '../../domain/types';
import { newId } from '../../storage';
import { billFileName, humanSize } from '../../storage/fileChunks';
import { siteAddress } from '../siteAddress';
import type { Household } from '../useHousehold';
import ChargeEditor from './ChargeEditor';
import FilePreview from './FilePreview';
import ImportDialog from './ImportDialog';
import ShareButtons from './ShareButtons';
import { billMessage, houseParts } from '../../domain/shareMessage';
import { StatusBadge } from './PeriodsView';
import SplitTable from './SplitTable';
import { ChevronLeftIcon, DocumentIcon, ImageIcon, PlusIcon, TrashIcon } from './icons';
import Sheet from './Sheet';
import { BillMark, Swatch, utilityColor } from './utilityColors';
import { Badge, Banner, BillName, Button, Card, Empty, Field, formatDate, formatDateRange, IconButton, inputClass } from './primitives';

export default function PeriodEditor({
  household,
  period,
  onClose,
}: {
  household: Household;
  period: BillPeriod;
  onClose: () => void;
}) {
  const { data, resultsById, backend, access, enterAdminMode, canEdit, collectorOf, lookOf } = household;
  const kinds = data.settings.billKinds ?? [];
  const automaticKind = useMemo(() => {
    if (kinds.length === 0) return null;
    const unpicked = data.periods.map((p) => (p.id === period.id ? { ...p, kindId: undefined } : p));
    return billLooks(unpicked, kinds).get(period.id)?.kind ?? null;
  }, [data.periods, kinds, period.id]);
  const [editingCharge, setEditingCharge] = useState<Charge | null>(null);
  const [importing, setImporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const symbol = moneyStyle(data.settings);
  const result = resultsById.get(period.id);
  const editable = canEdit(period);

  const save = async (next: Partial<BillPeriod>) => {
    if (!backend) return;
    await backend.savePeriod({ ...period, ...next, updatedAt: new Date().toISOString() });
  };

  const saveCharge = async (charge: Charge) => {
    const exists = period.charges.some((c) => c.id === charge.id);
    await save({
      charges: exists
        ? period.charges.map((c) => (c.id === charge.id ? charge : c))
        : [...period.charges, charge],
    });
    setEditingCharge(null);
  };

  const deleteCharge = async (chargeId: string) => {
    await save({ charges: period.charges.filter((c) => c.id !== chargeId) });
    setEditingCharge(null);
  };

  const removePeriod = async () => {
    if (!backend) return;
    if (
      !confirm(
        `Delete "${period.label}" and every payment recorded against it? This cannot be undone.`,
      )
    ) {
      return;
    }
    await backend.deletePeriod(period.id);
    onClose();
  };

  const publish = async () => {
    if (
      !access.unlocked &&
      !confirm(
        `Publish "${period.label}" to housemates?\n\nOnce it is published, changing it needs admin mode.`,
      )
    ) {
      return;
    }
    await save({ status: 'published', publishedAt: period.publishedAt ?? new Date().toISOString() });
  };

  const dateWarning = useMemo(() => {
    const derived = daysBetween(period.startDate, period.endDate);
    if (derived === 0) return 'The end date is before the start date.';
    if (derived !== period.daysInPeriod) {
      return `The dates cover ${derived} days but the period length is set to ${period.daysInPeriod}. That is fine if a supplier bills on a different basis. Just make sure it is deliberate.`;
    }
    return null;
  }, [period.startDate, period.endDate, period.daysInPeriod]);

  return (
    <div className="space-y-4">
      <div className="space-y-2 no-print">
        <Button variant="ghost" className="-ml-2" onClick={onClose}>
          <ChevronLeftIcon className="size-[18px]" />
          All bills
        </Button>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2.5 text-[26px] font-semibold leading-tight tracking-tight text-ink-900">
              <BillMark look={lookOf(period)} size="lg" />
              <span className="min-w-0">
                {period.label ? <BillName label={period.label} locale={data.settings.locale} /> : 'New bill'}
              </span>
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-500">
              <StatusBadge status={period.status} />
              <span>
                {formatDateRange(period.startDate, period.endDate, data.settings.locale)},{' '}
                {period.daysInPeriod} days
              </span>
              {result && result.billedCents > 0 && (
                <span className="font-display font-semibold tabular text-ink-900">
                  {formatMoney(result.billedCents, symbol)}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {period.status !== 'draft' && result && (
              <Button onClick={() => setSharing(true)}>Share</Button>
            )}
            {period.status === 'draft' && (
              <Button variant="primary" onClick={() => void publish()}>
                Publish to housemates
              </Button>
            )}
            {period.status !== 'draft' && access.unlocked && (
              <Button onClick={() => void save({ status: 'draft' })}>Unpublish</Button>
            )}
          </div>
        </div>
      </div>

      {sharing && result && (
        <ShareSheet
          message={billMessage({
            label: period.label,
            parts: houseParts(result, data.houses),
            totalCents: result.collectibleCents,
            due: period.dueDate ? formatDate(period.dueDate, data.settings.locale) : undefined,
            symbol,
            url: siteAddress(),
          })}
          onClose={() => setSharing(false)}
        />
      )}

      {period.status === 'draft' && (
        <Banner tone="warn">
          A draft: housemates can't see it until you publish it.
        </Banner>
      )}

      {!editable && (
        <Banner tone="info">
          Published, so it's locked.
          {access.hasAdminMode && (
            <>
              {' '}
              <button type="button" className="font-semibold underline" onClick={enterAdminMode}>
                Turn on admin mode
              </button>{' '}
              to change it.
            </>
          )}
        </Banner>
      )}

      {result?.warnings.map((warning) => (
        <Banner key={warning} tone="error">
          {warning}
        </Banner>
      ))}

      <Card title="Details">
        {!editable ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 px-4 py-4 text-sm sm:grid-cols-4 sm:px-5">
            <div className="col-span-2">
              <dt className="text-xs text-ink-500">Covers</dt>
              <dd className="mt-0.5 text-ink-900">
                {formatDateRange(period.startDate, period.endDate, data.settings.locale)},{' '}
                {period.daysInPeriod} days
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Invoice date</dt>
              <dd className="mt-0.5 text-ink-900">{formatDate(period.issueDate, data.settings.locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-500">Payment due</dt>
              <dd className="mt-0.5 text-ink-900">{formatDate(period.dueDate, data.settings.locale)}</dd>
            </div>
          </dl>
        ) : (
          <div className="grid gap-3 px-4 py-4 min-[380px]:grid-cols-2 sm:px-5 lg:grid-cols-5">
            <Field label="Name" className="min-[380px]:col-span-2 lg:col-span-1">
              <input
                className={inputClass}
                value={period.label}
                disabled={!editable}
                onChange={(e) => void save({ label: e.target.value })}
              />
            </Field>
            <Field label="From">
              <input
                className={inputClass}
                type="date"
                value={period.startDate}
                disabled={!editable}
                onChange={(e) => {
                  const startDate = e.target.value;
                  void save({ startDate, daysInPeriod: daysBetween(startDate, period.endDate) });
                }}
              />
            </Field>
            <Field label="To">
              <input
                className={inputClass}
                type="date"
                value={period.endDate}
                disabled={!editable}
                onChange={(e) => {
                  const endDate = e.target.value;
                  void save({ endDate, daysInPeriod: daysBetween(period.startDate, endDate) });
                }}
              />
            </Field>
            <Field label="Invoice date">
              <input
                className={inputClass}
                type="date"
                value={period.issueDate ?? ''}
                disabled={!editable}
                onChange={(e) => void save({ issueDate: e.target.value || undefined })}
              />
            </Field>
            <Field label="Payment due">
              <input
                className={inputClass}
                type="date"
                value={period.dueDate ?? ''}
                disabled={!editable}
                onChange={(e) => void save({ dueDate: e.target.value || undefined })}
              />
            </Field>
          </div>
        )}
        {dateWarning && (
          <div className="px-4 pb-4 sm:px-5">
            <Banner tone="warn">{dateWarning}</Banner>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-4 py-2.5 text-sm sm:px-5">
          <label htmlFor="collector" className="text-xs font-medium text-ink-600">
            Collected by
          </label>
          {access.runBills ? (
            <select
              id="collector"
              className={`${inputClass} w-auto py-1.5`}
              value={period.collectorUid ?? ''}
              onChange={(e) => void save({ collectorUid: e.target.value || undefined })}
            >
              <option value="">Any manager</option>
              {data.users
                .filter((u) => u.role !== 'room' || u.uid === period.collectorUid)
                .map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName || u.email}
                  </option>
                ))}
            </select>
          ) : (
            <span className="text-ink-800">{collectorOf(period).name ?? 'Any manager'}</span>
          )}
        </div>
        {kinds.length > 0 && access.runBills && (
          <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 px-4 py-2.5 text-sm sm:px-5">
            <label htmlFor="kind" className="text-xs font-medium text-ink-600">
              Kind
            </label>
            <select
              id="kind"
              className={`${inputClass} w-auto py-1.5`}
              value={kinds.some((k) => k.id === period.kindId) ? period.kindId : ''}
              onChange={(e) => void save({ kindId: e.target.value || undefined })}
            >
              <option value="">{automaticKind ? `Automatic: ${automaticKind.name}` : 'Automatic'}</option>
              {kinds.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {kind.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </Card>

      <Card
        title="Charges"
        actions={
          editable && (
            <>
              <Button onClick={() => setImporting(true)}>Import a bill</Button>
              <Button
                variant="primary"
                onClick={() =>
                  setEditingCharge({
                    id: newId('charge'),
                    label: '',
                    source: '',
                    amountCents: 0,
                    houseIds: data.houses.map((h) => h.id),
                    basis: 'perPerson',
                    collect: true,
                  })
                }
              >
                Add charge
              </Button>
            </>
          )
        }
      >
        {period.charges.length === 0 ? (
          <Empty>
            No charges yet. Import the bill, or add them by hand.
          </Empty>
        ) : (
          <ul className="divide-y divide-ink-100">
            {period.charges.map((charge) => {
              const chargeResult = result?.charges.find((c) => c.charge.id === charge.id);
              return (
                <li key={charge.id}>
                  <button
                    type="button"
                    onClick={() => setEditingCharge(charge)}
                    disabled={!editable}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-ink-50 disabled:cursor-default disabled:hover:bg-transparent sm:px-5"
                  >
                    <div className="flex min-w-0 gap-2.5">
                      <Swatch color={utilityColor(charge.label)} className="mt-[7px]" />
                      <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink-900">
                          {charge.label || 'Untitled charge'}
                        </span>
                        {charge.houseIds.length === 0 ? (
                          <Badge>nobody</Badge>
                        ) : data.houses.length <= 1 ? null : charge.houseIds.length > 1 ? (
                          <Badge tone="night">{houseNames(data.houses, charge.houseIds)}</Badge>
                        ) : (
                          <Badge>{whichHouses(data.houses, charge.houseIds)}</Badge>
                        )}
                        {!charge.collect && <Badge tone="amber">paid direct</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-ink-500">
                        {charge.source || 'no source noted'}
                        {charge.reference && ` #${charge.reference}`}
                        {', '}
                        {charge.basis === 'perPerson'
                          ? 'per person'
                          : charge.basis === 'perRoom'
                            ? 'per room'
                            : 'custom split'}
                        {charge.coversFrom &&
                          charge.coversTo &&
                          `, covers ${formatDateRange(charge.coversFrom, charge.coversTo, data.settings.locale)}`}
                      </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-medium tabular text-ink-900">
                        {formatMoney(charge.amountCents, symbol)}
                      </div>
                      {chargeResult && !charge.collect && (
                        <div className="text-xs text-ink-500">not collected</div>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {result && (
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-ink-100 px-4 py-3 text-sm sm:px-5">
            <span className="font-semibold text-ink-900">
              {result.billedCents === result.collectibleCents ? 'Total' : 'Billed'}{' '}
              <span className="tabular">{formatMoney(result.billedCents, symbol)}</span>
            </span>
            {result.billedCents !== result.collectibleCents && (
            <span className="text-ink-600">
              To collect{' '}
              <span className="font-medium tabular text-ink-900">
                {formatMoney(result.collectibleCents, symbol)}
              </span>
              <span className="text-ink-500"> (the rest is paid direct)</span>
            </span>
            )}
          </div>
        )}
      </Card>

      <ResultsCard household={household} period={period} />
      <OccupancyCard household={household} period={period} onSave={save} editable={editable} />
      <BillFilesCard household={household} period={period} />

      {access.unlocked && (
        <div className="pt-2 no-print">
          <Button variant="danger" onClick={() => void removePeriod()}>
            Delete this bill
          </Button>
        </div>
      )}

      {editingCharge && editable && (
        <ChargeEditor
          household={household}
          charge={editingCharge}
          onSave={saveCharge}
          onDelete={
            period.charges.some((c) => c.id === editingCharge.id)
              ? () => void deleteCharge(editingCharge.id)
              : undefined
          }
          onCancel={() => setEditingCharge(null)}
        />
      )}

      {importing && editable && (
        <ImportDialog
          household={household}
          period={period}
          onCancel={() => setImporting(false)}
          onDone={() => setImporting(false)}
        />
      )}
    </div>
  );
}

function OccupancyCard({
  household,
  period,
  onSave,
  editable,
}: {
  household: Household;
  period: BillPeriod;
  onSave: (next: Partial<BillPeriod>) => Promise<void>;
  editable: boolean;
}) {
  const { data } = household;
  const [open, setOpen] = useState(
    () => Object.keys(period.occupancy).length > 0,
  );

  const update = (roomId: string, patch: { persons?: number; occupiedDays?: number }) => {
    const room = data.rooms.find((r) => r.id === roomId);
    const current = period.occupancy[roomId] ?? (room ? occupancyFor(period, room) : { persons: 0, occupiedDays: 0 });
    void onSave({ occupancy: { ...period.occupancy, [roomId]: { ...current, ...patch } } });
  };

  return (
    <Card title="Who was here" subtitle="Only needed when someone moved in or out part way through.">
      {!open && (
        <div className="px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-sm font-semibold text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
            aria-expanded={false}
          >
            + See people and days, room by room
          </button>
        </div>
      )}
      {open && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[26rem] text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs text-ink-500">
                <th className="py-2 pl-4 pr-3 font-medium sm:pl-5">Room</th>
                <th className="px-3 font-medium">People</th>
                <th className="py-2 pl-3 pr-4 font-medium sm:pr-5">
                  Days here (of {period.daysInPeriod})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {data.rooms.map((room) => {
                const occ = occupancyFor(period, room);
                return (
                  <tr key={room.id}>
                    <td className="py-2 pl-4 pr-3 sm:pl-5">
                      <span className="font-medium text-ink-800">{room.name}</span>
                      {data.houses.length > 1 && (
                        <span className="ml-1.5 text-xs text-ink-400">{houseName(data.houses, room.houseId)}</span>
                      )}
                    </td>
                    <td className="px-3">
                      <input
                        className={`${inputClass} w-20`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={occ.persons}
                        disabled={!editable}
                        onChange={(e) => update(room.id, { persons: Number(e.target.value) })}
                      />
                    </td>
                    <td className="py-2 pl-3 pr-4 sm:pr-5">
                      <input
                        className={`${inputClass} w-20`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={period.daysInPeriod}
                        value={occ.occupiedDays}
                        disabled={!editable}
                        onChange={(e) => update(room.id, { occupiedDays: Number(e.target.value) })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function BillFilesCard({ household, period }: { household: Household; period: BillPeriod }) {
  const { data, backend, access } = household;
  const files = data.attachments.filter((a) => a.periodId === period.id && !a.paymentId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError((err as Error)?.message ?? 'That did not work.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (file: Attachment) => {
    if (!confirm(`Delete ${file.name}? The bill itself stays, only the file goes.`)) return;
    void run(async () => backend?.deleteAttachment(file.id));
  };

  return (
    <Card
      title="Bill files"
      subtitle="Everyone in the house can see these."
      actions={
        access.runBills && (
          <>
            <Button onClick={() => picker.current?.click()} disabled={busy}>
              <PlusIcon className="size-[18px]" />
              {busy ? 'Working…' : 'Add file'}
            </Button>
            <input
              ref={picker}
              type="file"
              className="hidden"
              accept="application/pdf,image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  void run(async () => {
                    const taken = data.attachments
                      .filter((a) => a.periodId === period.id)
                      .map((a) => a.name);
                    const named = new File([file], billFileName(period.label, file.name, taken), {
                      type: file.type,
                    });
                    await backend?.addAttachment(period.id, named);
                  });
                }
              }}
            />
          </>
        )
      }
    >
      {error && (
        <div className="px-4 pt-4 sm:px-5">
          <Banner tone="error">{error}</Banner>
        </div>
      )}

      {preview && backend && (
        <FilePreview backend={backend} file={preview} onClose={() => setPreview(null)} />
      )}
      {files.length === 0 ? (
        <Empty>No files yet.</Empty>
      ) : (
        <ul className="divide-y divide-ink-100">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-1 pr-2 sm:pr-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPreview(file)}
                className="group flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left sm:pl-5"
              >
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-600">
                  {file.contentType.startsWith('image/') ? (
                    <ImageIcon className="size-5" />
                  ) : (
                    <DocumentIcon className="size-5" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink-900 group-hover:underline">
                    {file.name}
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-500">
                    {humanSize(file.sizeBytes)}, kept{' '}
                    {formatDate(localDateOf(file.uploadedAt), data.settings.locale)}
                  </span>
                </span>
              </button>
              {access.unlocked && (
                <IconButton label={`Delete ${file.name}`} disabled={busy} onClick={() => remove(file)}>
                  <TrashIcon />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ShareSheet({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <Sheet
      onClose={onClose}
      header={
        <>
          <h2 className="text-lg font-semibold leading-snug text-ink-900">Tell the house</h2>
          <Button onClick={onClose}>Close</Button>
        </>
      }
    >
      <p className="whitespace-pre-line rounded-xl bg-ink-50 px-3.5 py-3 text-sm leading-relaxed text-ink-800">
        {message}
      </p>
      <div className="mt-4">
        <ShareButtons message={message} />
      </div>
    </Sheet>
  );
}

function ResultsCard({ household, period }: { household: Household; period: BillPeriod }) {
  const { data, resultsById } = household;
  const result = resultsById.get(period.id);
  if (!result || result.statements.length === 0) return null;

  return (
    <Card
      title="The split"
      subtitle="Housemates see this too."
    >
      <SplitTable period={period} result={result} symbol={moneyStyle(data.settings)} houses={data.houses} />
    </Card>
  );
}

export { toDecimal, parseAmount };
