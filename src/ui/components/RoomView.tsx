/** What a room sees. */

import { useMemo, useState } from 'react';
import { formatMoney } from '../../domain/money';
import type { Attachment, Payment } from '../../domain/types';
import { newId } from '../../storage';
import { humanSize } from '../../storage/fileChunks';
import { downloadAttachment } from '../download';
import type { Household } from '../useHousehold';
import PaymentDialog from './PaymentDialog';
import { Badge, Banner, Button, Card, Empty, formatDate } from './primitives';

export default function RoomView({ household }: { household: Household }) {
  const { data, periods, resultsById, ledgerFor, myRoomId, backend, auth } = household;
  const [paying, setPaying] = useState<string | null>(null);
  const symbol = data.settings.currencySymbol;

  const room = data.rooms.find((r) => r.id === myRoomId);
  const visible = useMemo(() => periods.filter((p) => p.status !== 'draft'), [periods]);
  const ledger = useMemo(
    () => (myRoomId ? ledgerFor(myRoomId) : null),
    [myRoomId, ledgerFor],
  );

  const billFiles = useMemo(() => {
    const shown = new Set(visible.map((p) => p.id));
    return data.attachments
      .filter((a) => shown.has(a.periodId))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }, [data.attachments, visible]);

  const [fileError, setFileError] = useState<string | null>(null);
  const download = async (file: Attachment) => {
    if (!backend) return;
    setFileError(null);
    try {
      await downloadAttachment(backend, file);
    } catch (err) {
      setFileError((err as Error)?.message ?? 'Could not fetch that file.');
    }
  };

  if (!room || !myRoomId) {
    return (
      <Banner tone="info">
        Your login is not linked to a room yet, so there is nothing to show. The house admin can
        link it under <strong>People</strong>.
      </Banner>
    );
  }

  const current = visible[0];
  const currentStatement = current
    ? resultsById.get(current.id)?.statements.find((s) => s.roomId === myRoomId)
    : undefined;

  const recordPayment = async (amountCents: number, paidOn: string, method: string, note: string) => {
    if (!backend || !current) return;
    const payment: Payment = {
      id: newId('pay'),
      periodId: current.id,
      roomId: myRoomId,
      amountCents,
      paidOn,
      method: method || undefined,
      note: note || undefined,
      status: 'claimed',
      recordedBy: auth.user?.uid ?? 'unknown',
      recordedAt: new Date().toISOString(),
    };
    await backend.savePayment(payment);
    setPaying(null);
  };

  return (
    <div className="space-y-4">
      <Card
        title={`${room.name} · house ${room.houseId}`}
        subtitle={
          ledger && ledger.balanceCents !== 0
            ? `Overall balance across every month: ${formatMoney(ledger.balanceCents, symbol)}`
            : 'You are all square across every month.'
        }
      >
        {!current || !currentStatement ? (
          <Empty>No bills have been published for you yet.</Empty>
        ) : (
          <div className="px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-ink-500">
                  {current.label}
                  {current.dueDate && ` · due ${formatDate(current.dueDate, data.settings.locale)}`}
                </p>
                <p className="mt-1 text-3xl font-semibold tracking-tight tabular text-ink-900">
                  {formatMoney(currentStatement.balanceCents, symbol)}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {currentStatement.balanceCents <= 0
                    ? 'Nothing outstanding for this month.'
                    : `of ${formatMoney(currentStatement.totalDueCents, symbol)} owed`}
                  {currentStatement.pendingCents > 0 &&
                    ` · ${formatMoney(currentStatement.pendingCents, symbol)} waiting to be confirmed`}
                </p>
              </div>
              {currentStatement.balanceCents > 0 && (
                <Button variant="primary" onClick={() => setPaying(current.id)}>
                  I've paid this
                </Button>
              )}
            </div>

            {currentStatement.pendingCents > 0 && (
              <div className="mt-4">
                <Banner tone="info">
                  You have recorded a payment of{' '}
                  {formatMoney(currentStatement.pendingCents, symbol)}. It counts once the admin
                  confirms it arrived.
                </Banner>
              </div>
            )}

            <ul className="mt-5 divide-y divide-ink-100 border-t border-ink-100">
              {currentStatement.lines.map((line) => {
                const charge = current.charges.find((c) => c.id === line.chargeId);
                if (!charge) return null;
                return (
                  <li
                    key={line.chargeId}
                    className="flex items-start justify-between gap-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-ink-800">{charge.label}</div>
                      <div className="mt-0.5 text-xs text-ink-500">
                        {formatMoney(charge.amountCents, symbol)} total
                        {charge.houseIds.length > 1
                          ? ` · shared with ${charge.houseIds.join(' & ')}`
                          : ` · house ${charge.houseIds[0]} only`}
                        {!charge.collect && ' · paid direct, not collected'}
                      </div>
                    </div>
                    <div className="shrink-0 font-medium tabular text-ink-900">
                      {formatMoney(line.shareCents, symbol)}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 space-y-1 border-t-2 border-ink-200 pt-3">
              <div className="flex justify-between gap-4 font-semibold text-ink-900">
                <span>Total for {current.label}</span>
                <span className="tabular">
                  {formatMoney(currentStatement.totalDueCents, symbol)}
                </span>
              </div>
              {currentStatement.paidCents > 0 && (
                <div className="flex justify-between gap-4 text-sm text-ink-600">
                  <span>Paid so far</span>
                  <span className="tabular">
                    −{formatMoney(currentStatement.paidCents, symbol)}
                  </span>
                </div>
              )}
              {currentStatement.directDueCents > 0 && (
                <div className="flex justify-between gap-4 text-sm text-ink-500">
                  <span>Paid direct to the supplier (not collected here)</span>
                  <span className="tabular">
                    {formatMoney(currentStatement.directDueCents, symbol)}
                  </span>
                </div>
              )}
            </div>

            <p className="mt-4 text-xs text-ink-500">
              Your share is worked out on {currentStatement.occupancy.persons}{' '}
              {currentStatement.occupancy.persons === 1 ? 'person' : 'people'}
              {currentStatement.occupancy.occupiedDays !== current.daysInPeriod &&
                ` for ${currentStatement.occupancy.occupiedDays} of ${current.daysInPeriod} days`}
              .
            </p>

            {data.settings.payTo && (
              <div className="mt-4 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700">
                <span className="font-medium text-ink-900">How to pay: </span>
                {data.settings.payTo}
              </div>
            )}
          </div>
        )}
      </Card>

      <Card title="Your history" subtitle="Every month, oldest first.">
        {!ledger || ledger.entries.length === 0 ? (
          <Empty>Nothing yet.</Empty>
        ) : (
          <ul className="divide-y divide-ink-100">
            {ledger.entries.map((entry) => (
              <li
                key={entry.periodId}
                className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0">
                  <div className="font-medium text-ink-800">{entry.label}</div>
                  <div className="mt-0.5 text-xs text-ink-500">
                    owed {formatMoney(entry.dueCents, symbol)} · paid{' '}
                    {formatMoney(entry.paidCents, symbol)}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  {entry.runningBalanceCents === 0 ? (
                    <Badge tone="green">settled</Badge>
                  ) : (
                    <>
                      <div className="font-medium tabular text-ink-900">
                        {formatMoney(entry.runningBalanceCents, symbol)}
                      </div>
                      <div className="text-[11px] text-ink-400">running balance</div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Bill files"
        subtitle="The original invoices behind these charges. Check them yourself whenever you like."
      >
        {fileError && (
          <div className="px-4 pt-4 sm:px-5">
            <Banner tone="error">{fileError}</Banner>
          </div>
        )}
        {billFiles.length === 0 ? (
          <Empty>No bills have been attached yet.</Empty>
        ) : (
          <ul className="divide-y divide-ink-100">
            {billFiles.map((file) => {
              const period = periods.find((p) => p.id === file.periodId);
              return (
                <li
                  key={file.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-ink-800">{file.name}</div>
                    <div className="mt-0.5 text-xs text-ink-500">
                      {period?.label ?? 'unknown month'} · {humanSize(file.sizeBytes)}
                    </div>
                  </div>
                  <Button onClick={() => void download(file)}>Download</Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {paying && currentStatement && (
        <PaymentDialog
          symbol={symbol}
          defaultAmountCents={currentStatement.balanceCents}
          periodLabel={current?.label ?? ''}
          onCancel={() => setPaying(null)}
          onSubmit={recordPayment}
        />
      )}
    </div>
  );
}
