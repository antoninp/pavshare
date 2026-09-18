/** What a room sees. */

import { useMemo, useState } from 'react';
import type { PeriodResult, RoomStatement } from '../../domain/calc';
import { formatMoney } from '../../domain/money';
import type { Attachment, BillPeriod, Payment } from '../../domain/types';
import { newId } from '../../storage';
import { billFileName } from '../../storage/fileChunks';
import type { Household } from '../useHousehold';
import FilePreview from './FilePreview';
import PaymentDialog from './PaymentDialog';
import SplitTable from './SplitTable';
import { Badge, Banner, Button, Card, Empty, formatDate } from './primitives';

interface Bill {
  period: BillPeriod;
  statement: RoomStatement;
  result: PeriodResult;
}

export default function RoomView({
  household,
  view = 'current',
}: {
  household: Household;
  view?: 'current' | 'bills';
}) {
  const { data, periods, resultsById, ledgerFor, myRoomId, backend, auth, collectorOf } = household;
  const [paying, setPaying] = useState<string | null>(null);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const symbol = data.settings.currencySymbol;
  const locale = data.settings.locale;

  const room = data.rooms.find((r) => r.id === myRoomId);
  const visible = useMemo(() => periods.filter((p) => p.status !== 'draft'), [periods]);
  const ledger = useMemo(
    () => (myRoomId ? ledgerFor(myRoomId) : null),
    [myRoomId, ledgerFor],
  );

  const bills = useMemo<Bill[]>(() => {
    if (!myRoomId) return [];
    return [...visible]
      .reverse()
      .map((period) => {
        const result = resultsById.get(period.id);
        return {
          period,
          result,
          statement: result?.statements.find((s) => s.roomId === myRoomId),
        };
      })
      .filter((bill): bill is Bill => !!bill.statement && !!bill.result);
  }, [visible, resultsById, myRoomId]);

  const open = useMemo(() => bills.filter((b) => b.statement.balanceCents > 0), [bills]);

  const myPaymentIds = useMemo(
    () => new Set(data.payments.filter((p) => p.roomId === myRoomId).map((p) => p.id)),
    [data.payments, myRoomId],
  );

  const notReceivedFor = (periodId: string) =>
    data.payments.filter(
      (p) => p.periodId === periodId && p.roomId === myRoomId && p.status === 'rejected',
    );

  const filesFor = (periodId: string) =>
    data.attachments
      .filter((a) => a.periodId === periodId && (!a.paymentId || myPaymentIds.has(a.paymentId)))
      .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));

  if (!room || !myRoomId) {
    return (
      <Banner tone="info">
        Your login is not linked to a room yet, so there is nothing to show. The house admin can
        link it under <strong>People</strong>.
      </Banner>
    );
  }

  const recordPayment = async (
    periodId: string,
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof?: File,
  ) => {
    if (!backend) return;
    const payment: Payment = {
      id: newId('pay'),
      periodId,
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

    if (proof) {
      const label = bills.find((b) => b.period.id === periodId)?.period.label ?? 'payment';
      const taken = data.attachments.map((a) => a.name);
      const named = new File([proof], billFileName(room.name + ' paid ' + label, proof.name, taken), {
        type: proof.type,
      });
      await backend.addAttachment(periodId, named, { paymentId: payment.id });
    }

    setPaying(null);
  };

  const shown = open.length > 0 ? open : bills.slice(-1);
  const owed = open.reduce((a, b) => a + b.statement.balanceCents, 0);
  const sent = open.reduce((a, b) => a + Math.min(b.statement.pendingCents, b.statement.balanceCents), 0);
  const payingBill = bills.find((b) => b.period.id === paying);

  const payees = [
    ...open
      .reduce((groups, bill) => {
        const key = bill.period.collectorUid ?? '';
        const group = groups.get(key) ?? { key, ...collectorOf(bill.period), cents: 0 };
        group.cents += bill.statement.balanceCents;
        return groups.set(key, group);
      }, new Map<string, { key: string; name: string | null; payTo: string; cents: number }>())
      .values(),
  ];

  const opened = bills.find((b) => b.period.id === openId);
  const billCardFor = (bill: Bill) => (
    <BillCard
      key={bill.period.id}
      bill={bill}
      symbol={symbol}
      locale={locale}
      collector={collectorOf(bill.period).name}
      notReceived={notReceivedFor(bill.period.id)}
      receipt={data.attachments.find((a) => a.periodId === bill.period.id && a.receipt)}
      onPay={() => setPaying(bill.period.id)}
      onView={setPreview}
    />
  );

  const allBills = opened ? (
    <>
      <Button variant="ghost" onClick={() => setOpenId(null)}>
        ← All bills
      </Button>
      {billCardFor(opened)}
      {filesFor(opened.period.id).length > 0 && (
        <Card title="Files" subtitle="The invoice, your own payment screenshots, and proof it was paid on.">
          <div className="px-4 py-3 sm:px-5">
            <FileChips files={filesFor(opened.period.id)} onOpen={setPreview} />
          </div>
        </Card>
      )}
    </>
  ) : (
    <Card title="Bills" subtitle="Every bill you are part of, newest first. Tap one to see it in full.">
      {bills.length === 0 ? (
        <Empty>No bills have been published for you yet.</Empty>
      ) : (
        <ul className="divide-y divide-ink-100">
          {[...bills].reverse().map(({ period, statement, result }) => {
            const collector = collectorOf(period).name;
            return (
              <li key={period.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpenId(period.id);
                    window.scrollTo(0, 0);
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-ink-50 sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium text-ink-900">{period.label}</span>
                      <span className="flex items-center gap-1.5">
                        {statement.balanceCents <= 0 ? (
                          <Badge tone="green">paid</Badge>
                        ) : statement.pendingCents > 0 ? (
                          <Badge tone="blue">waiting to confirm</Badge>
                        ) : (
                          <Badge tone="amber">to pay</Badge>
                        )}
                        {period.settlement && <Badge tone="green">landlord paid</Badge>}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-500">
                      {formatDate(period.startDate, locale)} – {formatDate(period.endDate, locale)}
                      {collector && ` · owed to ${collector}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-medium tabular text-ink-900">
                      {formatMoney(statement.totalDueCents, symbol)}
                    </div>
                    <div className="text-xs tabular text-ink-500">
                      of {formatMoney(result.billedCents, symbol)}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );

  return (
    <div className="space-y-4">
      {view === 'bills' ? (
        allBills
      ) : (
        <>
          <Card title={roomTitle(room.name, room.houseId)}>
            <div className="px-4 py-4 sm:px-5">
              <p className="text-xs font-medium text-ink-500">
                {open.length === 0
                  ? 'Nothing outstanding'
                  : `Owing across ${open.length} ${open.length === 1 ? 'bill' : 'bills'}`}
              </p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-ink-900">
                {formatMoney(owed, symbol)}
              </p>
              {sent > 0 && (
                <p className="mt-1 text-xs font-medium text-sky-700">
                  {sent >= owed
                    ? 'All of it sent, waiting to be confirmed.'
                    : `${formatMoney(sent, symbol)} of it sent, waiting to be confirmed.`}
                </p>
              )}
              {ledger && ledger.balanceCents !== owed && (
                <p className="mt-1 text-xs text-ink-500">
                  {ledger.balanceCents < 0
                    ? `${formatMoney(-ledger.balanceCents, symbol)} in credit across every month — you have paid a little over.`
                    : `${formatMoney(ledger.balanceCents, symbol)} across every month, counting what you have already paid.`}
                </p>
              )}

              {payees.length > 1 || payees[0]?.name ? (
                <ul className="mt-4 space-y-2">
                  {payees.map((payee) => (
                    <li key={payee.key} className="rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-medium text-ink-900">Pay {payee.name ?? 'the house'}</span>
                        <span className="font-semibold tabular text-ink-900">
                          {formatMoney(payee.cents, symbol)}
                        </span>
                      </div>
                      {payee.payTo && <p className="mt-0.5 whitespace-pre-line">{payee.payTo}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                data.settings.payTo && (
                  <div className="mt-4 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700">
                    <span className="font-medium text-ink-900">How to pay: </span>
                    {data.settings.payTo}
                  </div>
                )
              )}
            </div>
          </Card>

          {bills.length === 0 ? (
            <Card>
              <Empty>No bills have been published for you yet.</Empty>
            </Card>
          ) : (
            shown.map(billCardFor)
          )}
          <Card
            title="Your history"
            subtitle="Newest first, with the invoice, your payment screenshot, and proof the bill was paid on."
          >
            {!ledger || ledger.entries.length === 0 ? (
              <Empty>Nothing yet.</Empty>
            ) : (
              <ul className="divide-y divide-ink-100">
                {[...ledger.entries].reverse().map((entry) => {
                  const files = filesFor(entry.periodId);
                  const settlement = data.periods.find((p) => p.id === entry.periodId)?.settlement;
                  return (
                    <li
                      key={entry.periodId}
                      className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium text-ink-800">{entry.label}</span>
                          {files.length > 0 && (
                            <div className="basis-full sm:basis-auto">
                              <FileChips files={files} onOpen={setPreview} />
                            </div>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-500">
                          owed {formatMoney(entry.dueCents, symbol)} · paid{' '}
                          {formatMoney(entry.paidCents, symbol)}
                          {settlement && ` · paid to ${settlement.paidTo}`}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {entry.balanceCents <= 0 ? (
                          <Badge tone="green">settled</Badge>
                        ) : (
                          <>
                            <div className="font-medium tabular text-ink-900">
                              {formatMoney(entry.balanceCents, symbol)}
                            </div>
                            <div className="text-[11px] text-ink-400">still to pay</div>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}

      {preview && backend && (
        <FilePreview backend={backend} file={preview} onClose={() => setPreview(null)} />
      )}

      {payingBill && (
        <PaymentDialog
          symbol={symbol}
          defaultAmountCents={Math.max(
            0,
            payingBill.statement.balanceCents - payingBill.statement.pendingCents,
          )}
          periodLabel={payingBill.period.label}
          notice={
            payingBill.statement.pendingCents > 0
              ? `You've already recorded ${formatMoney(payingBill.statement.pendingCents, symbol)} for this bill, waiting for ${
                  collectorOf(payingBill.period).name ?? 'the manager'
                } to confirm. Only add this if you've sent more.`
              : undefined
          }
          title={
            collectorOf(payingBill.period).name
              ? `Record a payment to ${collectorOf(payingBill.period).name}`
              : undefined
          }
          onCancel={() => setPaying(null)}
          onSubmit={(amount, paidOn, method, note, proof) =>
            recordPayment(payingBill.period.id, amount, paidOn, method, note, proof)
          }
        />
      )}
    </div>
  );
}

function roomTitle(name: string, houseId: string): string {
  const title = /\b(house|room|flat|unit)\b/i.test(name) ? name : `${name}'s room`;
  return title.toLowerCase().includes(`house ${houseId}`.toLowerCase())
    ? title
    : `${title} · house ${houseId}`;
}

type ChipKind = 'Invoice' | 'Your payment' | 'Paid to landlord';

const CHIP_ICONS: Record<ChipKind, string> = {
  Invoice: '📄',
  'Your payment': '🧾',
  'Paid to landlord': '🏠',
};

function FileChips({ files, onOpen }: { files: Attachment[]; onOpen: (file: Attachment) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {files.map((file, _index, all) => {
        const kind = chipKind(file);
        const sameKind = all.filter((other) => chipKind(other) === kind);
        const label = sameKind.length > 1 ? `${kind} ${sameKind.indexOf(file) + 1}` : kind;
        return (
          <button
            key={file.id}
            type="button"
            title={file.name}
            onClick={() => onOpen(file)}
            className="inline-flex items-center gap-1 rounded-md bg-ink-100 px-1.5 py-0.5 text-[11px] font-medium text-ink-600 transition hover:bg-ink-200 hover:text-ink-800"
          >
            <span aria-hidden>{CHIP_ICONS[kind]}</span>
            {label}
          </button>
        );
      })}
    </div>
  );
}

function chipKind(file: Attachment): ChipKind {
  if (file.receipt) return 'Paid to landlord';
  return file.paymentId ? 'Your payment' : 'Invoice';
}

function BillCard({
  bill,
  symbol,
  locale,
  collector,
  notReceived = [],
  receipt,
  onPay,
  onView,
}: {
  bill: Bill;
  symbol: string;
  locale: string;
  collector: string | null;
  notReceived?: Payment[];
  receipt?: Attachment;
  onPay: () => void;
  onView: (file: Attachment) => void;
}) {
  const { period, statement, result } = bill;
  const covered = statement.pendingCents > 0 && statement.pendingCents >= statement.balanceCents;
  const settlement = period.settlement;
  const [showSplit, setShowSplit] = useState(false);

  return (
    <Card
      title={period.label}
      subtitle={
        period.dueDate
          ? `Due ${formatDate(period.dueDate, locale)}`
          : `${formatDate(period.startDate, locale)} – ${formatDate(period.endDate, locale)}`
      }
      actions={
        statement.balanceCents <= 0 ? (
          <Badge tone="green">paid</Badge>
        ) : covered ? (
          <Badge tone="blue">payment sent</Badge>
        ) : (
          <Button variant="primary" onClick={onPay}>
            {statement.pendingCents > 0 ? 'Pay the rest' : "I've paid this"}
          </Button>
        )
      }
    >
      <div className="px-4 py-4 sm:px-5">
        <p className="text-2xl font-semibold tracking-tight tabular text-ink-900">
          {formatMoney(Math.max(0, statement.balanceCents), symbol)}
        </p>
        <p className="mt-1 text-xs text-ink-500">
          {statement.balanceCents < 0
            ? `Paid in full — ${formatMoney(-statement.balanceCents, symbol)} over.`
            : statement.balanceCents === 0
              ? 'Nothing outstanding for this bill.'
              : `of ${formatMoney(statement.totalDueCents, symbol)} owed${collector ? ` to ${collector}` : ''}`}
          {statement.pendingCents > 0 &&
            ` · ${formatMoney(statement.pendingCents, symbol)} waiting to be confirmed`}
        </p>

        {notReceived.map((payment) => (
          <div key={payment.id} className="mt-4">
            <Banner tone="warn">
              {collector ?? 'The manager'} has not received the{' '}
              {formatMoney(payment.amountCents, symbol)} you recorded on{' '}
              {formatDate(payment.paidOn, locale)} yet. Check it went to the right account, and
              have a word if it did.
              {payment.reviewNote && <> They said: “{payment.reviewNote}”</>}
            </Banner>
          </div>
        ))}

        {statement.pendingCents > 0 && (
          <div className="mt-4">
            <Banner tone="info">
              You have recorded a payment of {formatMoney(statement.pendingCents, symbol)}. It
              counts once {collector ?? 'the manager'} confirms it arrived.
              {covered && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={onPay}
                    className="font-medium underline underline-offset-2"
                  >
                    Record another payment
                  </button>
                </>
              )}
            </Banner>
          </div>
        )}

        <ul className="mt-5 divide-y divide-ink-100 border-t border-ink-100">
          {statement.lines.map((line) => {
            const charge = period.charges.find((c) => c.id === line.chargeId);
            if (!charge) return null;
            return (
              <li key={line.chargeId} className="flex items-start justify-between gap-4 py-3">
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
            <span>Your share of {period.label}</span>
            <span className="tabular">{formatMoney(statement.totalDueCents, symbol)}</span>
          </div>
          {statement.paidCents > 0 && (
            <div className="flex justify-between gap-4 text-sm text-ink-600">
              <span>Paid so far</span>
              <span className="tabular">−{formatMoney(statement.paidCents, symbol)}</span>
            </div>
          )}
          {statement.directDueCents > 0 && (
            <div className="flex justify-between gap-4 text-sm text-ink-500">
              <span>Paid direct to the supplier (not collected here)</span>
              <span className="tabular">{formatMoney(statement.directDueCents, symbol)}</span>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-50 px-4 py-3 text-sm">
          {settlement ? (
            <span className="text-ink-700">
              <span aria-hidden>🏠 </span>
              <span className="font-medium text-ink-900">Paid to {settlement.paidTo}</span> on{' '}
              {formatDate(settlement.paidOn, locale)}
            </span>
          ) : (
            <span className="text-ink-600">
              <span aria-hidden>🏠 </span>
              Not paid to the landlord yet
            </span>
          )}
          {receipt && (
            <Button variant="ghost" onClick={() => onView(receipt)}>
              Screenshot
            </Button>
          )}
        </div>

        <p className="mt-4 text-xs text-ink-500">
          Your share is worked out on {statement.occupancy.persons}{' '}
          {statement.occupancy.persons === 1 ? 'person' : 'people'}
          {statement.occupancy.occupiedDays !== period.daysInPeriod &&
            ` for ${statement.occupancy.occupiedDays} of ${period.daysInPeriod} days`}
          .
        </p>

        <button
          type="button"
          onClick={() => setShowSplit((v) => !v)}
          className="mt-3 text-sm font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
          aria-expanded={showSplit}
        >
          {showSplit ? '− Hide the whole split' : "+ See the whole house's split"}
        </button>
      </div>

      {showSplit && (
        <div className="border-t border-ink-100">
          <SplitTable
            period={period}
            result={result}
            symbol={symbol}
            highlightRoomId={statement.roomId}
          />
        </div>
      )}
    </Card>
  );
}
