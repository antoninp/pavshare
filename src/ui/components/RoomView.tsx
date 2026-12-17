/** What a room sees. */

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { acrossBills, type PeriodResult, type RoomStatement } from '../../domain/calc';
import { awaitsReceipt } from '../../domain/collector';
import { billsToMatch, paymentsForParts, type Part } from '../../domain/matchPayment';
import { canFixMixup, findMixups, mixupBillsFor, type Mixup } from '../../domain/mixups';
import MixupNotice, { fixMixup, MixupPreview } from './MixupNotice';
import PaidWith from './PaidWith';
import { transferOf } from '../../domain/transfers';
import { formatMoney, moneyStyle, type MoneyStyle, toDecimal } from '../../domain/money';
import { splitPayDetails } from '../../domain/payDetails';
import type { BillLook } from '../../domain/billKinds';
import type { Attachment, BillPeriod, Payment } from '../../domain/types';
import { everyonesPayments, type RoomPayments, type RoomStanding } from '../../domain/everyonesPayments';
import { newId } from '../../storage';
import type { Backend } from '../../storage/backend';
import { billFileName } from '../../storage/fileChunks';
import { closeInTab, openInTab, replaceInTab, useRoute } from '../history';
import { neighbours } from '../../domain/swipeBetween';
import SwipeBetween, { type SwipeNeighbour } from './SwipeBetween';
import type { Household } from '../useHousehold';
import FilePreview from './FilePreview';
import InlineFile from './InlineFile';
import PaidOnDialog from './PaidOnDialog';
import PaymentDialog from './PaymentDialog';
import { moneyFor } from '../../domain/whatFor';
import PaymentRow from './PaymentRow';
import { LandlordRow, ProofThumb } from './proof';
import { houseName, houseNames } from '../../domain/houses';
import type { House } from '../../domain/types';
import SplitTable from './SplitTable';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, CopyIcon, DocumentIcon } from './icons';
import { Badge, Banner, BillName, Button, Card, Empty, formatDate, formatDateRange } from './primitives';
import { BillMark, Swatch, utilityColor } from './utilityColors';

interface Bill {
  period: BillPeriod;
  statement: RoomStatement;
  result: PeriodResult;
}

export default function RoomView({
  household,
}: {
  household: Household;
}) {
  const { data, periods, resultsById, ledgerFor, myRoomId, backend, auth, access, collectorOf, lookOf } = household;
  const [paying, setPaying] = useState<string | null>(null);
  const [payingOn, setPayingOn] = useState<string | null>(null);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [fixing, setFixing] = useState<Mixup | null>(null);
  const route = useRoute();
  const openId = route.tab === 'mine' ? route.id : null;
  const setOpenId = (id: string | null) =>
    id ? openInTab({ tab: 'mine', id }) : closeInTab({ tab: 'mine', id: null });
  const symbol = moneyStyle(data.settings);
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

  const open = useMemo(() => bills.filter((b) => !b.statement.settled), [bills]);

  const mixups = useMemo(
    () =>
      myRoomId
        ? findMixups(
            mixupBillsFor(bills),
            data.payments.filter((p) => p.roomId === myRoomId),
          )
        : [],
    [bills, data.payments, myRoomId],
  );

  const notReceivedFor = (periodId: string) =>
    data.payments.filter(
      (p) => p.periodId === periodId && p.roomId === myRoomId && p.status === 'rejected',
    );


  const invoicesFor = (periodId: string) =>
    data.attachments
      .filter((a) => a.periodId === periodId && !a.paymentId && !a.receipt)
      .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));

  const proofFor = (paymentId: string) => data.attachments.find((a) => a.paymentId === paymentId);

  if (!room || !myRoomId) {
    return (
      <Banner tone="info">
        Your login is not linked to a room yet, so there is nothing to show. The house admin can
        link it under <strong>People</strong>.
      </Banner>
    );
  }

  const recordPayment = async (
    pickedId: string,
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof: File | undefined,
    parts: Part[] | undefined,
  ) => {
    if (!backend) return;
    const payments = paymentsForParts(
      parts ?? [{ periodId: pickedId, amountCents }],
      {
        roomId: myRoomId,
        paidOn,
        method: method || undefined,
        note: note || undefined,
        status: 'claimed',
        recordedBy: auth.user?.uid ?? 'unknown',
        recordedAt: new Date().toISOString(),
      },
      () => newId('pay'),
    );
    for (const payment of payments) await backend.savePayment(payment);

    if (proof) {
      const taken = data.attachments.map((a) => a.name);
      for (const payment of payments) {
        const label = periods.find((p) => p.id === payment.periodId)?.label ?? 'payment';
        const named = new File([proof], billFileName(room.name + ' paid ' + label, proof.name, taken), {
          type: proof.type,
        });
        taken.push(named.name);
        await backend.addAttachment(payment.periodId, named, { paymentId: payment.id });
      }
    }

    setPaying(null);
  };

  const awaitingReceipt = (bill: Bill) =>
    access.runBills &&
    awaitsReceipt(bill.period, bill.result.collectibleCents) &&
    bill.period.collectorUid === auth.user?.uid;
  const current = bills.filter((b) => !b.statement.settled || awaitingReceipt(b));
  const shown = current.length > 0 ? current : bills.slice(-1);
  const owed = open.reduce((a, b) => a + b.statement.balanceCents, 0);
  const payingBill = bills.find((b) => b.period.id === paying);

  const payees = [
    ...open
      .reduce((groups, bill) => {
        const key = bill.period.collectorUid ?? '';
        const group = groups.get(key) ?? { key, ...collectorOf(bill.period), bills: 0 };
        group.bills += 1;
        return groups.set(key, group);
      }, new Map<string, { key: string; name: string | null; payTo: string; bills: number }>())
      .values(),
  ];

  const opened = bills.find((b) => b.period.id === openId);
  const onPage = new Set(shown.map((b) => b.period.id));
  const mixupsOn = (periodId: string) =>
    mixups.filter((mixup) => shown.find((b) => mixup.periodIds.includes(b.period.id))?.period.id === periodId);
  const earlier = [...(ledger?.entries ?? [])].reverse().filter((e) => !onPage.has(e.periodId));
  const inOrder = [...shown.map((b) => b.period.id), ...earlier.map((e) => e.periodId)].filter((id) =>
    bills.some((b) => b.period.id === id),
  );
  const around = opened ? neighbours(inOrder, opened.period.id) : { previous: null, next: null };
  const neighbour = (id: string | null): SwipeNeighbour | null => {
    const bill = id ? bills.find((b) => b.period.id === id) : undefined;
    return bill ? { id: bill.period.id, label: bill.period.label, look: lookOf(bill.period) } : null;
  };

  const billCardFor = (bill: Bill, detail = false) => (
    <BillCard
      backend={backend}
      notices={mixupsOn(bill.period.id).map((mixup, index) => (
        <MixupNotice
          key={index}
          mixup={mixup}
          periods={periods}
          whose="your"
          symbol={symbol}
          locale={locale}
          canFix={!!backend && canFixMixup(mixup, { uid: auth.user?.uid, runsBills: access.runBills })}
          onPreview={() => setFixing(mixup)}
        />
      ))}
      key={bill.period.id}
      detail={detail}
      onOpen={() => setOpenId(bill.period.id)}
      bill={bill}
      look={lookOf(bill.period)}
      houses={data.houses}
      symbol={symbol}
      locale={locale}
      collector={collectorOf(bill.period).name}
      notReceived={detail ? [] : notReceivedFor(bill.period.id)}
      receipt={data.attachments.find((a) => a.periodId === bill.period.id && a.receipt)}
      invoices={invoicesFor(bill.period.id)}
      onPay={() => setPaying(bill.period.id)}
      onPaidOn={backend && awaitingReceipt(bill) ? () => setPayingOn(bill.period.id) : undefined}
      onView={setPreview}
    />
  );
  const payingOnPeriod = periods.find((p) => p.id === payingOn);

  const invoices = opened ? invoicesFor(opened.period.id) : [];
  const everyone = opened
    ? everyonesPayments(opened.result.statements, data.payments, opened.period.id, myRoomId)
    : [];

  const openedView = opened && (
    <>
      <SwipeBetween
        current={opened.period.id}
        currentLabel={opened.period.label}
        previous={neighbour(around.previous)}
        next={neighbour(around.next)}
        onGo={(id) => replaceInTab({ tab: 'mine', id })}
        locale={locale}
        header={
          <Button variant="ghost" className="-ml-2" onClick={() => setOpenId(null)}>
            <ChevronLeftIcon className="size-[18px]" />
            My share
          </Button>
        }
        className="space-y-4"
      >
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-6 lg:space-y-0 lg:[grid-template-areas:'bill_about'_'split_split'_'payments_.']">
          <div className="lg:[grid-area:bill]">{billCardFor(opened, true)}</div>
          <Card title="The whole house's split" className="lg:[grid-area:split]">
            <SplitTable
              period={opened.period}
              result={opened.result}
              symbol={symbol}
              houses={data.houses}
              highlightRoomId={opened.statement.roomId}
            />
          </Card>
          {everyone.length > 0 && backend && (
            <div className="lg:[grid-area:payments]">
              <PaymentsCard
                rooms={everyone}
                backend={backend}
                proofFor={proofFor}
                collector={collectorOf(opened.period).name}
                symbol={symbol}
                locale={locale}
                onView={setPreview}
                paidWith={(payment) => {
                  const transfer = transferOf(payment, data.payments);
                  return (
                    transfer && (
                      <PaidWith
                        {...transfer}
                        periods={periods}
                        symbol={symbol}
                        locale={locale}
                        canOpen={(id) => bills.some((b) => b.period.id === id)}
                        onOpenBill={setOpenId}
                      />
                    )
                  );
                }}
              />
            </div>
          )}
          <div className="lg:[grid-area:about]">
            <AboutBill
              period={opened.period}
              statement={opened.statement}
              collector={collectorOf(opened.period).name}
              locale={locale}
            />
          </div>
        </div>
        {invoices.length > 0 && backend && (
          <Card title={invoices.length === 1 ? 'The invoice' : 'The invoices'} className="overflow-hidden">
            <div className="divide-y divide-ink-100">
              {invoices.map((file) => (
                <InlineFile key={file.id} backend={backend} file={file} />
              ))}
            </div>
          </Card>
        )}
      </SwipeBetween>
    </>
  );

  const parts = moneyFor(
    open.map((bill) => ({ charges: bill.period.charges, lines: bill.statement.lines })),
  );
  const paidTowardsOpen = open.reduce((a, b) => a + b.statement.paidCents, 0);
  const across = ledger ? acrossBills(ledger.balanceCents, owed) : null;

  return (
    <div className="space-y-4">
      {openedView ? (
        openedView
      ) : (
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
          <section
            aria-label="What you owe"
            className="on-night rounded-3xl bg-night px-5 pb-5 pt-5 text-wall lg:sticky lg:top-28"
          >
            <p className="text-[13px] text-glass">{roomTitle(room.name, data.houses.length > 1 ? houseName(data.houses, room.houseId) : null)}</p>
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
            {across && (
              <p className="mt-1 text-xs text-glass">
                {across.kind === 'credit'
                  ? `${formatMoney(across.cents, symbol)} in credit across every month. You have paid a little over.`
                  : across.kind === 'short'
                    ? `${formatMoney(across.cents, symbol)} short across your bills.`
                    : `${formatMoney(across.cents, symbol)} across every month, counting what you have already paid.`}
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
                  <li key={payee.key} className="rounded-2xl bg-snow/[0.06] px-4 py-3 ring-1 ring-inset ring-snow/10">
                    <span className="block font-semibold">Pay {payee.name ?? 'the house'}</span>
                    {payee.bills > 1 && <span className="block text-xs text-glass">One payment per bill</span>}
                    {payee.payTo && <PayDetails text={payee.payTo} />}
                  </li>
                ))}
              </ul>
            ) : (
              data.settings.payTo && (
                <div className="mt-5 rounded-2xl bg-snow/[0.06] px-4 py-3 ring-1 ring-inset ring-snow/10">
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
              shown.map((bill) => billCardFor(bill))
            )}
            {earlier.length > 0 && (
            <Card title="Earlier bills">
                <ul className="divide-y divide-ink-100">
                  {earlier.map((entry) => {
                    const period = data.periods.find((p) => p.id === entry.periodId);
                    const settlement = period?.settlement;
                    return (
                      <li key={entry.periodId}>
                        <button
                          type="button"
                          onClick={() => setOpenId(entry.periodId)}
                          className="group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-ink-50 sm:px-5"
                        >
                          {period && <BillMark look={lookOf(period)} size="sm" className="self-start mt-0.5" />}
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-ink-900">
                              <BillName label={entry.label} locale={locale} />
                            </div>
                            <div className="mt-1 text-xs text-ink-500">
                              {entry.keptCents > 0 ? (
                                'You collected this'
                              ) : (
                                <>
                                  <span className="tabular">{formatMoney(entry.paidCents, symbol)}</span> paid
                                  {entry.shortCents > 0 && `, ${formatMoney(entry.shortCents, symbol)} short`}
                                </>
                              )}
                              {settlement && `, landlord paid`}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {entry.settled ? (
                              <Badge tone="green">settled</Badge>
                            ) : (
                              <span className="text-right">
                                <span className="block font-semibold tabular text-ink-900">
                                  {formatMoney(entry.balanceCents, symbol)}
                                </span>
                                <span className="block text-[11px] text-ink-500">still to pay</span>
                              </span>
                            )}
                            <ChevronRightIcon className="size-[18px] text-ink-300 transition group-hover:text-ink-500" />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
            </Card>
            )}
          </div>
        </div>
      )}

      {preview && backend && (
        <FilePreview backend={backend} file={preview} onClose={() => setPreview(null)} />
      )}

      {fixing && backend && room && (
        <MixupPreview
          mixup={fixing}
          periods={periods}
          whose="your"
          roomName={room.name}
          hasScreenshot={fixing.kind === 'split' && data.attachments.some((a) => a.paymentId === fixing.payment.id)}
          symbol={symbol}
          locale={locale}
          onFix={() => fixMixup(backend, fixing, data.attachments, periods, room.name)}
          onClose={() => setFixing(null)}
        />
      )}

      {payingOnPeriod && (
        <PaidOnDialog household={household} period={payingOnPeriod} onClose={() => setPayingOn(null)} />
      )}

      {payingBill && (
        <PaymentDialog
          symbol={symbol}
          nearEnoughCents={data.settings.nearEnoughCents}
          locale={locale}
          defaultAmountCents={Math.max(0, payingBill.statement.balanceCents)}
          periodLabel={payingBill.period.label}
          collector={collectorOf(payingBill.period).name}
          recorded={data.payments
            .filter((p) => p.roomId === myRoomId && p.status !== 'rejected')
            .map((p) => ({
              amountCents: p.amountCents,
              transferCents: p.transferCents,
              paidOn: p.paidOn,
              periodLabel: periods.find((x) => x.id === p.periodId)?.label ?? 'another bill',
            }))}
          matching={{ pickedId: payingBill.period.id, bills: billsToMatch(payingBill.period, bills) }}
          title={
            collectorOf(payingBill.period).name
              ? `Record a payment to ${collectorOf(payingBill.period).name}`
              : undefined
          }
          onCancel={() => setPaying(null)}
          onSubmit={(amount, paidOn, method, note, proof, _paidTo, parts) =>
            recordPayment(payingBill.period.id, amount, paidOn, method, note, proof, parts)
          }
        />
      )}
    </div>
  );
}

function roomTitle(name: string, house: string | null): string {
  const title = /\b(house|room|flat|unit)\b/i.test(name) ? name : `${name}'s room`;
  return !house || title.toLowerCase().includes(`house ${house}`.toLowerCase())
    ? title
    : `${title} · house ${house}`;
}

function InvoiceChips({ files, onOpen }: { files: Attachment[]; onOpen: (file: Attachment) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {files.map((file, index) => (
        <button
          key={file.id}
          type="button"
          title={file.name}
          onClick={() => onOpen(file)}
          className="inline-flex items-center gap-1 rounded-lg bg-ink-100 px-2 py-1 text-[11px] font-semibold text-ink-600 transition hover:bg-ink-200 hover:text-ink-900"
        >
          <DocumentIcon className="size-3.5" />
          {files.length > 1 ? `Invoice ${index + 1}` : 'Invoice'}
        </button>
      ))}
    </div>
  );
}

function PaymentsCard({
  rooms,
  backend,
  proofFor,
  collector,
  symbol,
  locale,
  onView,
  paidWith,
}: {
  rooms: RoomPayments[];
  backend: Backend;
  proofFor: (paymentId: string) => Attachment | undefined;
  collector: string | null;
  symbol: MoneyStyle;
  locale: string;
  onView: (file: Attachment) => void;
  paidWith: (payment: Payment) => ReactNode;
}) {
  return (
    <Card title="Payments">
      <div className="divide-y divide-ink-100">
        {rooms.map((room) => (
          <section key={room.roomId} className="px-4 py-3.5 sm:px-5">
            <header className="flex items-baseline justify-between gap-3">
              <h3 className="min-w-0 font-semibold text-ink-900">
                {room.roomName}
                {room.mine && (
                  <span className="ml-1.5 rounded bg-ink-900 px-1 py-px align-middle text-[10px] font-medium text-white">
                    you
                  </span>
                )}
              </h3>
              <Standing standing={room.standing} mine={room.mine} symbol={symbol} />
            </header>
            {room.payments.length > 0 && (
              <ul className="mt-2 space-y-3">
                {room.payments.map((payment) => {
                  const proof = proofFor(payment.id);
                  const transfer = paidWith(payment);
                  return (
                    <li key={payment.id}>
                      <PaymentRow
                        payment={payment}
                        symbol={symbol}
                        locale={locale}
                        compact
                        proof={proof && <ProofThumb backend={backend} file={proof} small linked={!!transfer} />}
                        onOpenProof={proof && (() => onView(proof))}
                        under={transfer}
                      >
                        {payment.status === 'rejected' && (
                          <Banner tone="warn">
                            {collector ?? 'The manager'} has not received this yet. Check it went to
                            the right account, and have a word if it did.
                            {payment.reviewNote && <> They said: “{payment.reviewNote}”</>}
                          </Banner>
                        )}
                      </PaymentRow>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </Card>
  );
}

function Standing({ standing, mine, symbol }: { standing: RoomStanding; mine: boolean; symbol: MoneyStyle }) {
  if (standing.kind === 'owes') {
    return (
      <span className="shrink-0 whitespace-nowrap text-sm text-ink-500">
        <span className="font-semibold tabular text-ink-900">{formatMoney(standing.cents, symbol)}</span> to pay
      </span>
    );
  }
  if (standing.kind === 'collects') {
    return (
      <span className="shrink-0 whitespace-nowrap text-sm text-ink-500">
        {mine ? 'You collect this' : 'Collects this bill'}
      </span>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-emerald-700">
      <CheckIcon className="size-4" />
      <span>
        Paid
        {standing.shortCents ? (
          <span className="text-amber-700">, {formatMoney(standing.shortCents, symbol)} short</span>
        ) : null}
      </span>
    </span>
  );
}

function PayDetails({ text }: { text: string }) {
  return (
    <p className="mt-1 whitespace-pre-line text-sm leading-7 text-glass">
      {splitPayDetails(text).map((part, index) =>
        part.kind === 'text' ? (
          <Fragment key={index}>{part.text}</Fragment>
        ) : (
          <CopyAccount key={index} shown={part.text} copy={part.copy} />
        ),
      )}
    </p>
  );
}

function CopyAccount({ shown, copy }: { shown: string; copy: string }) {
  const [copied, setCopied] = useState(false);
  const write = async () => {
    try {
      await navigator.clipboard.writeText(copy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void write()}
        aria-label={`Copy account number ${shown}`}
        className="relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-snow/10 px-1.5 py-0.5 align-baseline leading-5 font-semibold tabular text-wall ring-1 ring-inset ring-snow/15 transition before:absolute before:-inset-x-1 before:-inset-y-2.5 hover:bg-snow/15 active:scale-95"
      >
        {shown}
        {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
        {copied && (
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 rounded-md bg-wall px-2 py-0.5 text-xs font-semibold text-night shadow"
          >
            Copied
          </span>
        )}
      </button>
      <span className="sr-only" role="status">
        {copied ? 'Account number copied' : ''}
      </span>
    </>
  );
}

function CopyAmount({ cents }: { cents: number }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toDecimal(cents));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
    }
  };
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={copied ? 'Copied' : 'Copy the amount'}
      title="Copy the amount"
      className="inline-flex size-8 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 active:scale-95"
    >
      {copied ? <CheckIcon className="size-4 text-emerald-600" /> : <CopyIcon className="size-4" />}
    </button>
  );
}

function AboutBill({
  period,
  statement,
  collector,
  locale,
}: {
  period: BillPeriod;
  statement: RoomStatement;
  collector: string | null;
  locale: string;
}) {
  const sources = [
    ...new Map(
      period.charges
        .filter((charge) => charge.source)
        .map((charge) => [charge.source, charge.reference] as const),
    ),
  ];
  const { persons, occupiedDays } = statement.occupancy;
  const rows: Array<[string, string]> = [
    ...(sources.length > 0
      ? [
          [
            'From',
            sources
              .map(([source, reference]) => (reference ? `${source}, invoice ${reference}` : source))
              .join('\n'),
          ] as [string, string],
        ]
      : []),
    ['Covers', `${formatDateRange(period.startDate, period.endDate, locale)}, ${period.daysInPeriod} days`],
    ...(period.issueDate ? [['Invoice date', formatDate(period.issueDate, locale)] as [string, string]] : []),
    ...(period.dueDate ? [['Due', formatDate(period.dueDate, locale)] as [string, string]] : []),
    ['Collected by', collector ?? 'Whoever runs the bills'],
    [
      'Your room',
      `${persons} ${persons === 1 ? 'person' : 'people'}` +
        (occupiedDays !== period.daysInPeriod
          ? `, for ${occupiedDays} of ${period.daysInPeriod} days`
          : `, all ${period.daysInPeriod} days`),
    ],
  ];
  return (
    <Card title="About this bill">
      <dl className="divide-y divide-ink-100">
        {rows.map(([label, value], index) => (
          <div key={`${label}-${index}`} className="flex gap-4 px-4 py-2.5 text-sm sm:px-5">
            <dt className="w-24 shrink-0 text-ink-500">{label}</dt>
            <dd className="min-w-0 whitespace-pre-line text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function BillCard({
  bill,
  look,
  houses,
  symbol,
  locale,
  collector,
  notReceived = [],
  receipt,
  invoices = [],
  detail = false,
  onOpen,
  onPay,
  onPaidOn,
  notices,
  backend,
  onView,
}: {
  bill: Bill;
  backend: Backend | null;
  look: BillLook;
  houses: House[];
  symbol: MoneyStyle;
  locale: string;
  collector: string | null;
  notReceived?: Payment[];
  receipt?: Attachment;
  invoices?: Attachment[];
  detail?: boolean;
  onOpen?: () => void;
  onPay: () => void;
  onPaidOn?: () => void;
  notices?: React.ReactNode[];
  onView: (file: Attachment) => void;
}) {
  const { period, statement } = bill;
  const settlement = period.settlement;
  const owing = !statement.settled;
  const [showSplit, setShowSplit] = useState(false);

  return (
    <section className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
      <header className="flex items-start justify-between gap-4 px-4 pb-3 pt-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <BillMark look={look} className="mt-0.5" />
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold leading-snug text-ink-900">
              <BillName label={period.label} locale={locale} />
            </h2>
            <p className="mt-0.5 text-[13px] text-ink-500">
              {period.dueDate
                ? `Due ${formatDate(period.dueDate, locale)}`
                : formatDateRange(period.startDate, period.endDate, locale)}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          {owing ? (
            <>
              <div className="flex items-center justify-end gap-1">
                <CopyAmount cents={statement.balanceCents} />
                <p className="font-display text-[22px] font-semibold leading-tight tabular text-ink-900">
                  {formatMoney(statement.balanceCents, symbol)}
                </p>
              </div>
              <p className="text-xs text-ink-500">{collector ? `to pay ${collector}` : 'to pay'}</p>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-[13px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
              <CheckIcon className="size-4" />
              {statement.keptCents > 0
                ? 'You collect this'
                : statement.shortCents > 0
                  ? `Paid, ${formatMoney(statement.shortCents, symbol)} short`
                  : 'Paid'}
            </span>
          )}
        </div>
      </header>

      <div className="px-4 pb-4 sm:px-5">
        {notices?.map((notice, index) => (
          <div key={`mixup-${index}`} className="mb-3">
            {notice}
          </div>
        ))}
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

        {statement.settled && statement.paidCents > 0 && (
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
                      of <span className="tabular">{formatMoney(charge.amountCents, symbol)}</span>,{' '}
                      {houses.length === 2 && charge.houseIds.length === 2
                        ? 'both houses'
                        : charge.houseIds.length > 1
                          ? houseNames(houses, charge.houseIds)
                          : houses.length > 1
                            ? `house ${houseName(houses, charge.houseIds[0] ?? '')} only`
                            : 'the whole house'}
                      {!charge.collect && ', paid direct'}
                    </div>
                    {detail && (
                      <div className="mt-0.5 text-xs text-ink-500">
                        {charge.coversFrom && charge.coversTo
                          ? `${formatDateRange(charge.coversFrom, charge.coversTo, locale)}, `
                          : ''}
                        {charge.basis === 'perPerson'
                          ? 'split by people'
                          : charge.basis === 'perRoom'
                            ? 'split equally by room'
                            : 'split by set shares'}
                      </div>
                    )}
                  </div>
                </div>
                <div className="shrink-0 font-medium tabular text-ink-900">
                  {formatMoney(line.shareCents, symbol)}
                </div>
              </li>
            );
          })}
        </ul>

        {(statement.paidCents > 0 || statement.directDueCents > 0 || statement.keptCents > 0) && (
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
        )}

        {(settlement || statement.paidCents > 0 || statement.keptCents > 0) && (
          <div className="mt-4">
            <LandlordRow
              paid={!!settlement}
              receipt={receipt}
              backend={backend}
              onView={onView}
              action={onPaidOn && <Button onClick={onPaidOn}>I've paid it</Button>}
              text={
                settlement ? (
                  <>
                    <span className="block font-semibold text-ink-900">Paid to {settlement.paidTo}</span>
                    <span className="block text-xs text-ink-500">{formatDate(settlement.paidOn, locale)}</span>
                  </>
                ) : (
                  <span className="text-ink-600">Not paid to the landlord yet</span>
                )
              }
            />
          </div>
        )}

        {statement.occupancy.occupiedDays !== period.daysInPeriod && (
          <p className="mt-3 text-xs text-ink-500">
            Counted for {statement.occupancy.occupiedDays} of {period.daysInPeriod} days.
          </p>
        )}

        {invoices.length > 0 && !detail && (
          <div className="mt-4">
            <InvoiceChips files={invoices} onOpen={onView} />
          </div>
        )}

        {!detail && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => setShowSplit((v) => !v)}
              className="text-sm font-semibold text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
              aria-expanded={showSplit}
            >
              {showSplit ? '− Hide the whole split' : "+ See the whole house's split"}
            </button>
            {onOpen && (
              <button
                type="button"
                onClick={onOpen}
                className="inline-flex items-center gap-0.5 text-sm font-semibold text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
              >
                Bill in full
                <ChevronRightIcon className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {showSplit && !detail && (
        <div className={`border-t border-ink-100 ${owing ? 'border-b' : ''}`}>
          <SplitTable
            period={period}
            result={bill.result}
            symbol={symbol}
            houses={houses}
            highlightRoomId={statement.roomId}
          />
        </div>
      )}

      {owing && (
        <div className={`px-4 pb-4 sm:px-5 ${showSplit && !detail ? 'pt-4' : ''}`}>
          <Button variant="primary" className="w-full" onClick={onPay}>
            {statement.paidCents > 0 ? 'Pay the rest' : "I've paid this"}
          </Button>
        </div>
      )}
    </section>
  );
}
