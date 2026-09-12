/** Admin: everything about one billing period. */

import { useMemo, useRef, useState } from 'react';
import { canEditPeriod } from '../../domain/access';
import { daysBetween } from '../../domain/calc';
import { formatMoney, parseAmount, toDecimal } from '../../domain/money';
import type { Attachment, BillPeriod, Charge } from '../../domain/types';
import { newId } from '../../storage';
import { billFileName, humanSize } from '../../storage/fileChunks';
import { downloadAttachment } from '../download';
import type { Household } from '../useHousehold';
import ChargeEditor from './ChargeEditor';
import ImportDialog from './ImportDialog';
import { StatusBadge } from './PeriodsView';
import { Badge, Banner, Button, Card, Empty, Field, formatDate, inputClass } from './primitives';

export default function PeriodEditor({
  household,
  period,
  onClose,
}: {
  household: Household;
  period: BillPeriod;
  onClose: () => void;
}) {
  const { data, resultsById, backend, access, enterAdminMode } = household;
  const [editingCharge, setEditingCharge] = useState<Charge | null>(null);
  const [importing, setImporting] = useState(false);
  const symbol = data.settings.currencySymbol;
  const result = resultsById.get(period.id);
  const editable = canEditPeriod(access, period);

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
    await save({ status: 'published' });
  };

  const dateWarning = useMemo(() => {
    const derived = daysBetween(period.startDate, period.endDate);
    if (derived === 0) return 'The end date is before the start date.';
    if (derived !== period.daysInPeriod) {
      return `The dates cover ${derived} days but the period length is set to ${period.daysInPeriod}. That is fine if a supplier bills on a different basis — just make sure it is deliberate.`;
    }
    return null;
  }, [period.startDate, period.endDate, period.daysInPeriod]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 no-print">
        <Button variant="ghost" onClick={onClose}>
          ← All periods
        </Button>
        <div className="flex gap-2">
          {period.status === 'draft' && (
            <Button variant="primary" onClick={() => void publish()}>
              Publish to housemates
            </Button>
          )}
          {period.status === 'published' && (
            <>
              {access.unlocked && (
                <Button onClick={() => void save({ status: 'draft' })}>Unpublish</Button>
              )}
              <Button variant="primary" onClick={() => void save({ status: 'closed' })}>
                Close month
              </Button>
            </>
          )}
          {period.status === 'closed' && (
            <Button onClick={() => void save({ status: 'published' })}>Reopen</Button>
          )}
        </div>
      </div>

      {period.status === 'draft' && (
        <Banner tone="warn">
          This period is a draft — housemates cannot see it yet. Publish it when the numbers are
          right.
        </Banner>
      )}

      {!editable && (
        <Banner tone="info">
          This bill is {period.status === 'closed' ? 'closed' : 'published'}, so it is locked
          against accidental changes.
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

      <Card title="Period">
        <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-5">
          <Field label="Name" className="sm:col-span-2 lg:col-span-1">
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
        {dateWarning && (
          <div className="px-4 pb-4 sm:px-5">
            <Banner tone="warn">{dateWarning}</Banner>
          </div>
        )}
        <div className="flex items-center gap-2 border-t border-ink-100 px-4 py-2.5 text-xs text-ink-500 sm:px-5">
          <StatusBadge status={period.status} />
          <span>
            {period.daysInPeriod} days · {formatDate(period.startDate, data.settings.locale)} –{' '}
            {formatDate(period.endDate, data.settings.locale)}
          </span>
        </div>
      </Card>

      <Card
        title="Charges"
        subtitle="One line per charge on the bill. Each has its own scope and split."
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
            Nothing here yet. Import the PDF of a bill, or add the charges by hand.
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
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink-900">
                          {charge.label || 'Untitled charge'}
                        </span>
                        {charge.houseIds.length > 1 ? (
                          <Badge tone="blue">A &amp; B</Badge>
                        ) : (
                          <Badge>{charge.houseIds[0] ?? 'nobody'} only</Badge>
                        )}
                        {!charge.collect && <Badge tone="amber">paid direct</Badge>}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-500">
                        {charge.source || 'no source noted'}
                        {charge.reference && ` · #${charge.reference}`}
                        {' · '}
                        {charge.basis === 'perPerson'
                          ? 'per person'
                          : charge.basis === 'perRoom'
                            ? 'per room'
                            : 'custom split'}
                        {charge.coversFrom &&
                          charge.coversTo &&
                          ` · covers ${formatDate(charge.coversFrom, data.settings.locale)} – ${formatDate(charge.coversTo, data.settings.locale)}`}
                      </p>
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
            <span className="font-medium text-ink-900">
              Billed {formatMoney(result.billedCents, symbol)}
            </span>
            <span className="text-ink-600">
              To collect{' '}
              <span className="font-medium tabular text-ink-900">
                {formatMoney(result.collectibleCents, symbol)}
              </span>
              {result.billedCents !== result.collectibleCents && (
                <span className="text-ink-400"> (the rest is paid direct)</span>
              )}
            </span>
          </div>
        )}
      </Card>

      <BillFilesCard household={household} period={period} />
      <OccupancyCard household={household} period={period} onSave={save} editable={editable} />
      <ResultsCard household={household} period={period} />

      {access.unlocked && (
        <div className="pt-2 no-print">
          <Button variant="danger" onClick={() => void removePeriod()}>
            Delete this period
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
    const current = period.occupancy[roomId] ?? {
      persons: room?.persons ?? 0,
      occupiedDays: period.daysInPeriod,
    };
    void onSave({ occupancy: { ...period.occupancy, [roomId]: { ...current, ...patch } } });
  };

  return (
    <Card
      title="Who was here"
      subtitle="Only needed when someone moved in or out part way through."
      actions={
        <Button variant="ghost" onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide' : 'Show'}
        </Button>
      }
    >
      {open && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[26rem] text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="py-2 pl-4 pr-3 font-medium sm:pl-5">Room</th>
                <th className="px-3 font-medium">People</th>
                <th className="py-2 pl-3 pr-4 font-medium sm:pr-5">
                  Days here (of {period.daysInPeriod})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {data.rooms.map((room) => {
                const occ = period.occupancy[room.id];
                return (
                  <tr key={room.id}>
                    <td className="py-2 pl-4 pr-3 sm:pl-5">
                      <span className="font-medium text-ink-800">{room.name}</span>
                      <span className="ml-1.5 text-xs text-ink-400">{room.houseId}</span>
                    </td>
                    <td className="px-3">
                      <input
                        className={`${inputClass} w-20`}
                        type="number"
                        min={0}
                        value={occ?.persons ?? room.persons}
                        disabled={!editable}
                        onChange={(e) => update(room.id, { persons: Number(e.target.value) })}
                      />
                    </td>
                    <td className="py-2 pl-3 pr-4 sm:pr-5">
                      <input
                        className={`${inputClass} w-20`}
                        type="number"
                        min={0}
                        max={period.daysInPeriod}
                        value={occ?.occupiedDays ?? period.daysInPeriod}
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
      subtitle="The PDFs and screenshots these charges came from. Everyone in the house can download them."
      actions={
        access.runBills && (
          <>
            <Button onClick={() => picker.current?.click()} disabled={busy}>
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
      {files.length === 0 ? (
        <Empty>No files kept for this period yet.</Empty>
      ) : (
        <ul className="divide-y divide-ink-100">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-ink-800">{file.name}</div>
                <div className="mt-0.5 text-xs text-ink-500">
                  {humanSize(file.sizeBytes)} · kept{' '}
                  {formatDate(file.uploadedAt.slice(0, 10), data.settings.locale)}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      if (backend) await downloadAttachment(backend, file);
                    })
                  }
                >
                  Download
                </Button>
                {access.unlocked && (
                  <Button variant="ghost" disabled={busy} onClick={() => remove(file)}>
                    ✕
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ResultsCard({ household, period }: { household: Household; period: BillPeriod }) {
  const { data, resultsById } = household;
  const result = resultsById.get(period.id);
  const symbol = data.settings.currencySymbol;
  if (!result || result.statements.length === 0) return null;

  return (
    <Card title="The split" subtitle="What each room owes, and where it comes from.">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
              <th className="py-2 pl-4 pr-3 font-medium sm:pl-5">Room</th>
              {period.charges.map((charge) => (
                <th key={charge.id} className="px-3 text-right font-medium">
                  <span className="block max-w-[7rem] truncate" title={charge.label}>
                    {charge.label || 'Charge'}
                  </span>
                </th>
              ))}
              <th className="py-2 pl-3 pr-4 text-right font-medium text-ink-600 sm:pr-5">Owes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {result.statements.map((statement) => (
              <tr key={statement.roomId}>
                <td className="py-2.5 pl-4 pr-3 sm:pl-5">
                  <span className="font-medium text-ink-800">{statement.roomName}</span>
                  <span className="ml-1.5 text-xs text-ink-400">{statement.houseId}</span>
                </td>
                {period.charges.map((charge) => {
                  const line = statement.lines.find((l) => l.chargeId === charge.id);
                  return (
                    <td key={charge.id} className="px-3 text-right tabular text-ink-600">
                      {line ? (
                        formatMoney(line.shareCents, symbol)
                      ) : (
                        <span className="text-ink-300">—</span>
                      )}
                    </td>
                  );
                })}
                <td className="py-2.5 pl-3 pr-4 text-right font-semibold tabular text-ink-900 sm:pr-5">
                  {formatMoney(statement.totalDueCents, symbol)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-ink-200 text-ink-900">
              <td className="py-2.5 pl-4 pr-3 font-semibold sm:pl-5">Total</td>
              {period.charges.map((charge) => {
                const chargeResult = result.charges.find((c) => c.charge.id === charge.id);
                return (
                  <td key={charge.id} className="px-3 text-right font-medium tabular">
                    {formatMoney(chargeResult?.collectibleCents ?? 0, symbol)}
                  </td>
                );
              })}
              <td className="py-2.5 pl-3 pr-4 text-right font-semibold tabular sm:pr-5">
                {formatMoney(result.collectibleCents, symbol)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

export { toDecimal, parseAmount };
