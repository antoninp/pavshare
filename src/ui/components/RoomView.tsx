/** What a room sees. */

import { useMemo, useState, type ReactNode } from 'react';
import type { PeriodResult, RoomStatement } from '../../domain/calc';
import { formatMoney } from '../../domain/money';
import type { Attachment, BillPeriod, Payment } from '../../domain/types';
import { newId } from '../../storage';
import { billFileName } from '../../storage/fileChunks';
import { closeInTab, openInTab, useRoute } from '../history';
import type { Household } from '../useHousehold';
import FilePreview from './FilePreview';
import PaymentDialog from './PaymentDialog';
import { moneyFor } from '../../domain/whatFor';
import SplitTable from './SplitTable';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DocumentIcon,
  HouseIcon,
  ReceiptIcon,
} from './icons';
import { Badge, Banner, Button, Card, Empty, formatDate, formatDateRange } from './primitives';
import { ChargeSwatches, Swatch, utilityColor } from './utilityColors';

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
  const route = useRoute();
  const openId = view === 'bills' && route.tab === 'bills' ? route.id : null;
  const setOpenId = (id: string | null) =>
    id ? openInTab({ tab: 'bills', id }) : closeInTab({ tab: 'bills', id: null });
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
      <Button variant="ghost" className="-ml-2" onClick={() => setOpenId(null)}>
        <ChevronLeftIcon className="size-[18px]" />
        All bills
      </Button>
      {billCardFor(opened)}
      {filesFor(opened.period.id).length > 0 && (
        <Card title="Files" subtitle="The invoice, your own payment screenshots, and proof it was paid on.">
          <div className="px-4 py-3.5 sm:px-5">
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
                  onClick={() => setOpenId(period.id)}
                  className="group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-ink-50 sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-ink-900">{period.label}</span>
                      <span className="flex items-center gap-1.5">
                        {statement.balanceCents <= 0 ? (
                          <Badge tone="green">paid</Badge>
                        ) : (
                          <Badge tone="amber">to pay</Badge>
                        )}
                        {period.settlement && <Badge tone="green">landlord paid</Badge>}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-2 text-xs text-ink-500">
                      <ChargeSwatches charges={period.charges} />
                      <span className="truncate">
                        {formatDateRange(period.startDate, period.endDate, locale)}
                        {collector && `, owed to ${collector}`}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <div className="font-semibold tabular text-ink-900">
                        {formatMoney(statement.totalDueCents, symbol)}
                      </div>
                      <div className="text-xs text-ink-500">
                        of <span className="tabular">{formatMoney(result.billedCents, symbol)}</span>
                      </div>
                    </div>
                    <ChevronRightIcon className="size-[18px] text-ink-300 transition group-hover:text-ink-500" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );

  const parts = moneyFor(
    open.map((bill) => ({ charges: bill.period.charges, lines: bill.statement.lines })),
  );
  const paidTowardsOpen = open.reduce((a, b) => a + b.statement.paidCents, 0);

  return (
    <div className="space-y-4">
      {view === 'bills' ? (
        allBills
      ) : (
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
          <section
            aria-label="What you owe"
            className="on-night rounded-3xl bg-ink-900 px-5 pb-5 pt-5 text-wall lg:sticky lg:top-28"
          >
            <p className="text-[13px] text-glass">{roomTitle(room.name, room.houseId)}</p>
            <p className="mt-2 font-display text-5xl font-bold leading-none tracking-tight tabular">
              {formatMoney(owed, symbol)}
            </p>
            <p className="mt-2 text-sm text-glass">
              {open.length === 0
                ? 'Nothing to pay right now.'
                : `To pay across ${open.length} ${open.length === 1 ? 'bill' : 'bills'}${
                    paidTowardsOpen > 0
                      ? `, after the ${formatMoney(paidTowardsOpen, symbol)} you have paid`
                      : ''
                  }.`}
            </p>
            {ledger && ledger.balanceCents !== owed && (
              <p className="mt-1 text-xs text-glass">
                {ledger.balanceCents < 0
                  ? `${formatMoney(-ledger.balanceCents, symbol)} in credit across every month. You have paid a little over.`
                  : `${formatMoney(ledger.balanceCents, symbol)} across every month, counting what you have already paid.`}
              </p>
            )}

            {parts.length > 0 && (
              <div className="mt-5">
                <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full" aria-hidden>
                  {parts.map((part) => (
                    <span
                      key={part.label}
                      className="h-full min-w-1.5"
                      style={{ flexGrow: part.cents, backgroundColor: utilityColor(part.label) }}
                    />
                  ))}
                </div>
                <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 text-[13px]">
                  {parts.map((part) => (
                    <li key={part.label} className="flex min-w-0 items-center gap-2">
                      <Swatch color={utilityColor(part.label)} />
                      <span className="truncate text-glass">{part.label}</span>
                      <span className="ml-auto tabular text-wall">{formatMoney(part.cents, symbol)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {payees.length > 1 || payees[0]?.name ? (
              <ul className="mt-5 space-y-2">
                {payees.map((payee) => (
                  <li key={payee.key} className="rounded-2xl bg-white/[0.06] px-4 py-3 ring-1 ring-inset ring-white/10">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">Pay {payee.name ?? 'the house'}</span>
                      <span className="font-semibold tabular">{formatMoney(payee.cents, symbol)}</span>
                    </div>
                    {payee.payTo && <PayDetails text={payee.payTo} />}
                  </li>
                ))}
              </ul>
            ) : (
              data.settings.payTo && (
                <div className="mt-5 rounded-2xl bg-white/[0.06] px-4 py-3 ring-1 ring-inset ring-white/10">
                  <span className="font-semibold">How to pay</span>
                  <PayDetails text={data.settings.payTo} />
                </div>
              )
            )}
          </section>

          <div className="space-y-4">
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
                <Empty>Nothing yet. Each bill shows up here once it is published.</Empty>
              ) : (
                <ul className="divide-y divide-ink-100">
                  {[...ledger.entries].reverse().map((entry) => {
                    const files = filesFor(entry.periodId);
                    const settlement = data.periods.find((p) => p.id === entry.periodId)?.settlement;
                    return (
                      <li
                        key={entry.periodId}
                        className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                            <span className="font-semibold text-ink-900">{entry.label}</span>
                            {files.length > 0 && (
                              <div className="basis-full sm:basis-auto">
                                <FileChips files={files} onOpen={setPreview} />
                              </div>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-ink-500">
                            <span className="tabular">{formatMoney(entry.dueCents, symbol)}</span> owed,{' '}
                            <span className="tabular">{formatMoney(entry.paidCents, symbol)}</span> paid
                            {settlement && `. Paid on to ${settlement.paidTo}.`}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {entry.balanceCents <= 0 ? (
                            <Badge tone="green">settled</Badge>
                          ) : (
                            <>
                              <div className="font-semibold tabular text-ink-900">
                                {formatMoney(entry.balanceCents, symbol)}
                              </div>
                              <div className="text-[11px] text-ink-500">still to pay</div>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {preview && backend && (
        <FilePreview backend={backend} file={preview} onClose={() => setPreview(null)} />
      )}

      {payingBill && (
        <PaymentDialog
          symbol={symbol}
          locale={locale}
          defaultAmountCents={Math.max(0, payingBill.statement.balanceCents)}
          periodLabel={payingBill.period.label}
          collector={collectorOf(payingBill.period).name}
          recorded={data.payments
            .filter((p) => p.roomId === myRoomId && p.status !== 'rejected')
            .map((p) => ({
              amountCents: p.amountCents,
              paidOn: p.paidOn,
              periodLabel: periods.find((x) => x.id === p.periodId)?.label ?? 'another bill',
            }))}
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

const CHIP_ICONS: Record<ChipKind, ReactNode> = {
  Invoice: <DocumentIcon className="size-3.5" />,
  'Your payment': <ReceiptIcon className="size-3.5" />,
  'Paid to landlord': <HouseIcon className="size-3.5" />,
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
            className="inline-flex items-center gap-1 rounded-lg bg-ink-100 px-2 py-1 text-[11px] font-semibold text-ink-600 transition hover:bg-ink-200 hover:text-ink-900"
          >
            {CHIP_ICONS[kind]}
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

function PayDetails({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
    }
  };
  return (
    <div className="mt-1 flex items-start justify-between gap-3">
      <p className="min-w-0 whitespace-pre-line text-sm text-glass">{text}</p>
      <button
        type="button"
        onClick={() => void copy()}
        className="-mr-1.5 -mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-wall transition hover:bg-white/10 active:scale-95"
      >
        {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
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
  const settlement = period.settlement;
  const [showSplit, setShowSplit] = useState(false);
  const owing = statement.balanceCents > 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
      <header className="flex items-start justify-between gap-4 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold leading-snug text-ink-900">{period.label}</h2>
          <p className="mt-0.5 text-[13px] text-ink-500">
            {period.dueDate
              ? `Due ${formatDate(period.dueDate, locale)}`
              : formatDateRange(period.startDate, period.endDate, locale)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {owing ? (
            <>
              <p className="font-display text-[22px] font-semibold leading-tight tabular text-ink-900">
                {formatMoney(statement.balanceCents, symbol)}
              </p>
              <p className="text-xs text-ink-500">{collector ? `to pay ${collector}` : 'to pay'}</p>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[13px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
              <CheckIcon className="size-4" />
              Paid
            </span>
          )}
        </div>
      </header>

      <div className="px-4 pb-4 sm:px-5">
        {notReceived.map((payment) => (
          <div key={payment.id} className="mb-3">
            <Banner tone="warn">
              {collector ?? 'The manager'} has not received the{' '}
              {formatMoney(payment.amountCents, symbol)} you recorded on{' '}
              {formatDate(payment.paidOn, locale)} yet. Check it went to the right account, and
              have a word if it did.
              {payment.reviewNote && <> They said: “{payment.reviewNote}”</>}
            </Banner>
          </div>
        ))}

        {statement.balanceCents <= 0 && statement.paidCents > 0 && (
          <div className="mb-3">
            <Banner tone="success">
              Nothing more to do. {collector ?? 'Whoever collects this'} will let you know if it
              does not turn up in their account.{' '}
              <button
                type="button"
                onClick={onPay}
                className="font-semibold underline underline-offset-2"
              >
                Record another payment
              </button>
            </Banner>
          </div>
        )}

        <ul className="divide-y divide-ink-100 border-t border-ink-100">
          {statement.lines.map((line) => {
            const charge = period.charges.find((c) => c.id === line.chargeId);
            if (!charge) return null;
            return (
              <li key={line.chargeId} className="flex items-start justify-between gap-4 py-3">
                <div className="flex min-w-0 gap-2.5">
                  <Swatch color={utilityColor(charge.label)} className="mt-[5px]" />
                  <div className="min-w-0">
                    <div className="font-medium text-ink-900">{charge.label}</div>
                    <div className="mt-0.5 text-xs text-ink-500">
                      <span className="tabular">{formatMoney(charge.amountCents, symbol)}</span> total,{' '}
                      {charge.houseIds.length > 1
                        ? `shared with ${charge.houseIds.join(' & ')}`
                        : `house ${charge.houseIds[0]} only`}
                      {!charge.collect && '. Paid direct, not collected.'}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 font-medium tabular text-ink-900">
                  {formatMoney(line.shareCents, symbol)}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="space-y-1 border-t border-ink-200 pt-3">
          <div className="flex items-baseline justify-between gap-4 font-semibold text-ink-900">
            <span>Your share</span>
            <span className="font-display text-[17px] tabular">
              {formatMoney(statement.totalDueCents, symbol)}
            </span>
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

        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-ink-50 px-3.5 py-2.5 text-sm">
          <span className="flex min-w-0 items-center gap-2.5">
            <HouseIcon
              className={`size-[18px] ${settlement ? 'text-emerald-600' : 'text-ink-400'}`}
            />
            {settlement ? (
              <span className="text-ink-700">
                <span className="font-semibold text-ink-900">Paid to {settlement.paidTo}</span> on{' '}
                {formatDate(settlement.paidOn, locale)}
              </span>
            ) : (
              <span className="text-ink-600">Not paid to the landlord yet</span>
            )}
          </span>
          {receipt && (
            <Button variant="ghost" className="-my-1 -mr-1.5 shrink-0" onClick={() => onView(receipt)}>
              Proof
            </Button>
          )}
        </div>

        <p className="mt-3 text-xs text-ink-500">
          Your share is worked out on {statement.occupancy.persons}{' '}
          {statement.occupancy.persons === 1 ? 'person' : 'people'}
          {statement.occupancy.occupiedDays !== period.daysInPeriod &&
            ` for ${statement.occupancy.occupiedDays} of ${period.daysInPeriod} days`}
          .
        </p>

        <button
          type="button"
          onClick={() => setShowSplit((v) => !v)}
          className="mt-2 text-sm font-semibold text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
          aria-expanded={showSplit}
        >
          {showSplit ? '− Hide the whole split' : "+ See the whole house's split"}
        </button>
      </div>

      {showSplit && (
        <div className={`border-t border-ink-100 ${owing ? 'border-b' : ''}`}>
          <SplitTable
            period={period}
            result={result}
            symbol={symbol}
            highlightRoomId={statement.roomId}
          />
        </div>
      )}

      {owing && (
        <div className={`px-4 pb-4 sm:px-5 ${showSplit ? 'pt-4' : ''}`}>
          <Button variant="primary" className="w-full" onClick={onPay}>
            {statement.paidCents > 0 ? 'Pay the rest' : "I've paid this"}
          </Button>
        </div>
      )}
    </section>
  );
}
