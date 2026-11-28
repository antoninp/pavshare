/** Chasing the money, both ways round. */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { paidOnGap } from '../../domain/calc';
import { collectOrder, collectRows, type CollectRow } from '../../domain/collectList';
import { landlordOf } from '../../domain/collector';
import { neighbours } from '../../domain/swipeBetween';
import { usePinnedBar } from '../pinned';
import SwipeBetween, { type SwipeNeighbour } from './SwipeBetween';
import { billsToMatch, paymentsForParts, type Part } from '../../domain/matchPayment';
import { canFixMixup, findMixups, mixupBillsFor, type Mixup } from '../../domain/mixups';
import { transferOf } from '../../domain/transfers';
import MixupNotice, { fixMixup, MixupPreview } from './MixupNotice';
import { formatMoney } from '../../domain/money';
import type { Attachment, Payment } from '../../domain/types';
import { newId } from '../../storage';
import type { Backend } from '../../storage/backend';
import { billFileName } from '../../storage/fileChunks';
import type { Household } from '../useHousehold';
import FilePreview from './FilePreview';
import PaidOnDialog from './PaidOnDialog';
import PaidWith from './PaidWith';
import PaymentDialog from './PaymentDialog';
import { AddProofTile, LandlordRow, LinkMark, ProofThumb } from './proof';
import ShareButtons from './ShareButtons';
import Sheet, { focusOnOpen } from './Sheet';
import { houseParts, paidOnMessage, type HousePart } from '../../domain/shareMessage';
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  HouseIcon,
  ImageIcon,
  PlusIcon,
  TrashIcon,
  UndoIcon,
} from './icons';
import { Banner, BillName, Button, Card, Empty, Field, formatDate, inputClass } from './primitives';
import { BillMark } from './utilityColors';

export default function CollectView({ household }: { household: Household }) {
  const { data, periods, resultsById, backend, auth, access, collectorOf, myRoomId, lookOf } = household;
  const symbol = data.settings.currencySymbol;
  const locale = data.settings.locale;
  const order = useMemo(() => collectOrder(periods, resultsById), [periods, resultsById]);
  const collectable = useMemo(() => [...order.collecting, ...order.paid], [order]);
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [pickingPaid, setPickingPaid] = useState(false);
  const paidButton = useRef<HTMLButtonElement>(null);
  const phoneRow = useRef<HTMLDivElement>(null);
  const [recordingFor, setRecordingFor] = useState<string | null>(null);
  const [payingOn, setPayingOn] = useState(false);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [notReceiving, setNotReceiving] = useState<Payment | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [plainId, setPlainId] = useState<string | null>(null);
  const [fixing, setFixing] = useState<{ mixup: Mixup; roomName: string } | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);

  const active = collectable.find((p) => p.id === periodId) ?? collectable[0];
  const result = active ? resultsById.get(active.id) : undefined;
  const groups = result && active ? collectRows(result.statements, data.payments, active.id) : null;
  const paidOpen = active ? order.paid.find((p) => p.id === active.id) : undefined;

  const around = active ? neighbours(collectable.map((p) => p.id), active.id) : { previous: null, next: null };
  const neighbour = (id: string | null): SwipeNeighbour | null => {
    const period = id ? collectable.find((p) => p.id === id) : undefined;
    return period ? { id: period.id, label: period.label, look: lookOf(period) } : null;
  };

  const pinned = usePinnedBar();

  useEffect(() => {
    const row = phoneRow.current;
    const chip = active && row?.querySelector<HTMLElement>(`[data-bill="${CSS.escape(active.id)}"]`);
    if (!row || !chip) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    const gutter = 16;
    if (chipBox.left >= rowBox.left + gutter && chipBox.right <= rowBox.right - gutter) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollBy({ left: chipBox.left - rowBox.left - gutter, behavior: smooth ? 'smooth' : 'auto' });
  }, [active?.id]);

  const closePaidPicker = () => {
    setPickingPaid(false);
    requestAnimationFrame(() => paidButton.current?.focus({ preventScroll: true }));
  };

  const chip = (p: (typeof collectable)[number]) => {
    const on = p.id === active?.id;
    const waiting = (resultsById.get(p.id)?.outstandingCents ?? 0) > 0;
    return (
      <button
        key={p.id}
        type="button"
        role="radio"
        aria-checked={on}
        data-bill={p.id}
        onClick={() => setPeriodId(p.id)}
        className={`flex shrink-0 snap-start items-center gap-2 rounded-full py-2 pl-2 pr-3.5 text-sm font-semibold transition ${
          on ? 'bg-ink-900 text-white' : 'bg-white text-ink-700 ring-1 ring-inset ring-ink-200 hover:ring-ink-300'
        }`}
      >
        <BillMark look={lookOf(p)} size="sm" round />
        <span>
          <BillName label={p.label} locale={locale} />
        </span>
        {waiting && (
          <span className={`size-2 rounded-full ${on ? 'bg-amber-400' : 'bg-amber-500'}`} aria-label="still collecting" />
        )}
      </button>
    );
  };

  const review = async (payment: Payment, status: Payment['status'], reviewNote?: string) => {
    if (!backend) return;
    await backend.savePayment({
      ...payment,
      status,
      reviewedBy: auth.user?.uid ?? 'unknown',
      reviewedAt: new Date().toISOString(),
      reviewNote: reviewNote?.trim() || undefined,
    });
    setNotReceiving(null);
  };

  const openPayment = (payment: Payment, file?: Attachment) => {
    if (file) {
      setViewingId(payment.id);
      setPreview(file);
    } else {
      setPlainId(payment.id);
    }
  };
  const closePreview = () => {
    setPreview(null);
    setViewingId(null);
    setPlainId(null);
  };
  const viewing = data.payments.find((p) => p.id === viewingId) ?? null;
  const plain = data.payments.find((p) => p.id === plainId) ?? null;
  const footerFor = (payment: Payment) => {
    const transfer = transferOf(payment, data.payments);
    return (
      <PaymentFooter
        payment={payment}
        roomName={data.rooms.find((r) => r.id === payment.roomId)?.name ?? 'A room'}
        symbol={symbol}
        locale={locale}
        canDelete={access.unlocked}
        paidWith={
          transfer && (
            <PaidWith
              {...transfer}
              periods={periods}
              symbol={symbol}
              locale={locale}
              canOpen={(id) => collectable.some((p) => p.id === id)}
              onOpenBill={(id) => {
                closePreview();
                setPeriodId(id);
              }}
            />
          )
        }
        onNotReceived={() => {
          closePreview();
          setNotReceiving(payment);
        }}
        onArrived={() => void takeBackNotReceived(payment).then(closePreview)}
        onDelete={() =>
          void deletePayment(payment).then((deleted) => {
            if (deleted) closePreview();
          })
        }
      />
    );
  };

  const mixupsFor = (roomId: string) =>
    active
      ? findMixups(mixupBillsFor(billsOf(roomId)), data.payments.filter((p) => p.roomId === roomId)).filter(
          (mixup) => mixup.periodIds.includes(active.id),
        )
      : [];

  const takeBackNotReceived = async (payment: Payment) => {
    if (!backend) return;
    const { reviewedBy: _by, reviewedAt: _at, reviewNote: _note, ...rest } = payment;
    await backend.savePayment({ ...rest, status: 'claimed' });
  };

  const deletePayment = async (payment: Payment): Promise<boolean> => {
    if (!backend) return false;
    const room = data.rooms.find((r) => r.id === payment.roomId)?.name ?? 'the room';
    if (
      !confirm(
        `Delete ${room}'s payment of ${formatMoney(payment.amountCents, symbol)}?\n\nNothing will show they ever said they paid it. To say it never arrived, choose "Not received" instead.`,
      )
    ) {
      return false;
    }
    await backend.deletePayment(payment.id);
    return true;
  };

  const proofFor = (paymentId: string) => data.attachments.find((a) => a.paymentId === paymentId);

  const addProof = async (payment: Payment, file: File) => {
    if (!backend || !active) return;
    setProofError(null);
    try {
      const room = data.rooms.find((r) => r.id === payment.roomId)?.name ?? 'Room';
      const taken = data.attachments.map((a) => a.name);
      const named = new File([file], billFileName(`${room} paid ${active.label}`, file.name, taken), {
        type: file.type,
      });
      await backend.addAttachment(active.id, named, { paymentId: payment.id });
    } catch (err) {
      setProofError((err as Error)?.message ?? 'That file could not be kept.');
    }
  };

  const billsOf = (roomId: string) =>
    periods.flatMap((period) => {
      const statement = resultsById.get(period.id)?.statements.find((s) => s.roomId === roomId);
      return statement ? [{ period, statement }] : [];
    });

  const recordFor = async (
    roomId: string,
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof: File | undefined,
    parts: Part[] | undefined,
  ) => {
    if (!backend || !active) return;
    const now = new Date().toISOString();
    const uid = auth.user?.uid ?? 'unknown';
    const payments = paymentsForParts(
      parts ?? [{ periodId: active.id, amountCents }],
      {
        roomId,
        paidOn,
        method: method || undefined,
        note: note || undefined,
        status: 'confirmed',
        recordedBy: uid,
        recordedAt: now,
        reviewedBy: uid,
        reviewedAt: now,
      },
      () => newId('pay'),
    );
    for (const payment of payments) await backend.savePayment(payment);

    if (proof) {
      const room = data.rooms.find((r) => r.id === roomId)?.name ?? 'Room';
      const taken = data.attachments.map((a) => a.name);
      for (const payment of payments) {
        const label = periods.find((p) => p.id === payment.periodId)?.label ?? active.label;
        const named = new File([proof], billFileName(room + ' paid ' + label, proof.name, taken), {
          type: proof.type,
        });
        taken.push(named.name);
        await backend.addAttachment(payment.periodId, named, { paymentId: payment.id });
      }
    }

    setRecordingFor(null);
  };

  const removePaidOn = async () => {
    if (!backend || !active?.settlement) return;
    if (!confirm(`Remove the record of paying ${active.label} to ${active.settlement.paidTo}?`)) return;
    const { settlement: _removed, ...rest } = active;
    await backend.savePeriod({ ...rest, updatedAt: new Date().toISOString() });
    for (const file of data.attachments.filter((a) => a.periodId === active.id && a.receipt)) {
      await backend.deleteAttachment(file.id);
    }
  };

  return (
    <div className="space-y-4">
      {!active ? (
        <Banner tone="info">Publish a bill and it shows up here to collect.</Banner>
      ) : (
        <>
          <p className="mb-0.5 px-1 text-[13px] font-medium text-ink-500">Collecting for</p>
          <div
            ref={pinned.ref}
            className={`sticky z-10 -mx-4 border-b bg-ground px-4 py-1.5 transition-[border-color,box-shadow] **:scroll-mt-0 sm:-mx-6 sm:px-6 ${
              pinned.floating ? 'border-ink-200 shadow-[0_8px_12px_-10px_rgba(30,34,45,0.45)]' : 'border-transparent'
            }`}
            style={{ top: 'var(--pinned-top)' }}
          >
            <div
              ref={phoneRow}
              role="radiogroup"
              aria-label="Bill"
              className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:hidden"
            >
              {collectable.map(chip)}
            </div>
            <div className="hidden flex-wrap items-center gap-2 py-0.5 sm:flex">
              {order.collecting.length > 0 && (
                <div role="radiogroup" aria-label="Bills still collecting" className="contents">
                  {order.collecting.map(chip)}
                </div>
              )}
              {order.paid.length > 0 && (
                <button
                  ref={paidButton}
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setPickingPaid(true)}
                  className={`flex shrink-0 items-center gap-2 rounded-full py-2 text-sm font-semibold transition ${
                    paidOpen
                      ? 'bg-ink-900 pl-2 pr-3 text-white'
                      : 'bg-white pl-3.5 pr-3 text-ink-700 ring-1 ring-inset ring-ink-200 hover:ring-ink-300'
                  }`}
                >
                  {paidOpen ? (
                    <>
                      <BillMark look={lookOf(paidOpen)} size="sm" round />
                      <span>
                        <BillName label={paidOpen.label} locale={locale} />
                      </span>
                      <span className="sr-only">, one of the paid bills</span>
                    </>
                  ) : (
                    <>
                      <span>Paid bills</span>
                      <span className="rounded-full bg-ink-100 px-1.5 text-xs font-semibold tabular text-ink-600">
                        {order.paid.length}
                      </span>
                    </>
                  )}
                  <ChevronDownIcon className={`size-4 ${paidOpen ? 'text-white/70' : 'text-ink-400'}`} />
                </button>
              )}
            </div>
          </div>

          <SwipeBetween
            current={active.id}
            currentLabel={active.label}
            previous={neighbour(around.previous)}
            next={neighbour(around.next)}
            onGo={setPeriodId}
            locale={locale}
            className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-6 lg:space-y-0"
          >
            <div className="space-y-4">
              <section className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
                <header className="px-4 pb-4 pt-4 sm:px-5">
                  <h2 className="text-[17px] font-semibold leading-snug text-ink-900">Who has paid</h2>
                  {result && (
                    <p className="mt-0.5 text-[13px] text-ink-500">
                      <span className="font-display text-[15px] font-semibold tabular text-ink-900">
                        {formatMoney(result.collectedCents, symbol)}
                      </span>{' '}
                      of <span className="tabular">{formatMoney(result.collectibleCents, symbol)}</span>{' '}
                      in
                    </p>
                  )}
                  {result && result.collectibleCents > 0 && (
                    <div className="mt-3 flex h-2.5 gap-[3px]" aria-hidden>
                      {result.statements
                        .filter((s) => s.totalDueCents > 0)
                        .map((s) => {
                          const paid = Math.min(s.paidCents + s.keptCents, s.totalDueCents);
                          return (
                            <span
                              key={s.roomId}
                              title={s.roomName}
                              className="flex h-full min-w-1 overflow-hidden rounded-full bg-ink-100"
                              style={{ flexGrow: s.totalDueCents }}
                            >
                              <span className="h-full bg-emerald-600" style={{ width: `${(paid / s.totalDueCents) * 100}%` }} />
                            </span>
                          );
                        })}
                    </div>
                  )}
                </header>

                {proofError && (
                  <div className="px-4 pb-3 sm:px-5">
                    <Banner tone="error">{proofError}</Banner>
                  </div>
                )}

                {!groups || (groups.owing.length === 0 && groups.paid.length === 0 && !groups.own) ? (
                  <Empty>Nothing to collect for this bill.</Empty>
                ) : (
                  <>
                    {(
                      [
                        ['Still to pay', groups.owing],
                        ['Paid', groups.paid],
                      ] as const
                    ).map(
                      ([heading, rows]) =>
                        rows.length > 0 && (
                          <div key={heading} className="border-t border-ink-100">
                            <h3 className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-ink-500 sm:px-5">
                              {heading}
                            </h3>
                            <ul className="divide-y divide-ink-100">
                              {rows.map((row) => (
                                <CollectRowItem
                                  key={row.statement.roomId}
                                  row={row}
                                  backend={backend}
                                  symbol={symbol}
                                  proofFor={proofFor}
                                  linked={(payment) => transferOf(payment, data.payments) !== null}
                                  onOpen={openPayment}
                                  onMarkPaid={
                                    row.statement.settled ? undefined : () => setRecordingFor(row.statement.roomId)
                                  }
                                  notices={mixupsFor(row.statement.roomId).map((mixup, index) => (
                                    <MixupNotice
                                      key={index}
                                      mixup={mixup}
                                      periods={periods}
                                      whose="their"
                                      symbol={symbol}
                                      locale={locale}
                                      canFix={
                                        !!backend &&
                                        canFixMixup(mixup, { uid: auth.user?.uid, runsBills: access.runBills })
                                      }
                                      onPreview={() => setFixing({ mixup, roomName: row.statement.roomName })}
                                    />
                                  ))}
                                />
                              ))}
                            </ul>
                          </div>
                        ),
                    )}
                    {groups.own && (
                      <p className="border-t border-ink-100 px-4 py-3 text-[13px] text-ink-500 sm:px-5">
                        {groups.own.roomId === myRoomId
                          ? 'Your share'
                          : `${collectorOf(active).name ?? 'The collector'}'s share`}{' '}
                        <span className="tabular font-medium text-ink-700">
                          {formatMoney(groups.own.totalDueCents, symbol)}
                        </span>{' '}
                        is already with {groups.own.roomId === myRoomId ? 'you' : 'them'}.
                      </p>
                    )}
                  </>
                )}
              </section>
            </div>

            <div className="space-y-4">
              <PaidOnCard
                period={active}
                parts={result ? houseParts(result, data.houses) : []}
                collectedCents={result?.collectedCents ?? 0}
                collectibleCents={result?.collectibleCents ?? 0}
                outstandingCents={result?.outstandingCents ?? 0}
                landlord={landlordOf(data.settings, periods)}
                backend={backend}
                receipt={data.attachments.find((a) => a.periodId === active.id && a.receipt)}
                symbol={symbol}
                locale={locale}
                canRecord={access.runBills}
                canRemove={access.unlocked}
                onRecord={() => setPayingOn(true)}
                onRemove={() => void removePaidOn()}
                onView={setPreview}
              />
            </div>
          </SwipeBetween>
        </>
      )}

      {preview && backend && (
        <FilePreview
          backend={backend}
          file={preview}
          onClose={closePreview}
          footer={viewing && footerFor(viewing)}
        />
      )}

      {pickingPaid && (
        <Sheet
          onClose={closePaidPicker}
          header={
            <>
              <h2 className="text-lg font-semibold leading-snug text-ink-900">Paid bills</h2>
              <Button onClick={closePaidPicker}>Close</Button>
            </>
          }
        >
          <ul className="-mx-2 -my-1">
            {order.paid.map((p) => {
              const on = p.id === active?.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-current={on || undefined}
                    onClick={() => {
                      setPeriodId(p.id);
                      closePaidPicker();
                    }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-[15px] font-medium text-ink-900 transition hover:bg-ink-50"
                  >
                    <BillMark look={lookOf(p)} size="sm" />
                    <span className="min-w-0 flex-1">
                      <BillName label={p.label} locale={locale} />
                    </span>
                    {on && <CheckIcon className="size-5 shrink-0 text-emerald-600" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}

      {plain && (
        <Sheet
          onClose={closePreview}
          header={
            <>
              <h2 className="text-lg font-semibold leading-snug text-ink-900">
                {data.rooms.find((r) => r.id === plain.roomId)?.name ?? 'A room'}'s payment
              </h2>
              <Button onClick={closePreview}>Close</Button>
            </>
          }
          footer={footerFor(plain)}
        >
          <div className="flex items-center gap-4">
            {access.runBills && <AddProofTile onFile={(file) => void addProof(plain, file).then(closePreview)} />}
            <p className="text-sm text-ink-600">No screenshot was kept with this payment.</p>
          </div>
        </Sheet>
      )}

      {fixing && backend && (
        <MixupPreview
          mixup={fixing.mixup}
          periods={periods}
          whose="their"
          roomName={fixing.roomName}
          hasScreenshot={fixing.mixup.kind === 'split' && !!proofFor(fixing.mixup.payment.id)}
          symbol={symbol}
          locale={locale}
          onFix={() => fixMixup(backend, fixing.mixup, data.attachments, periods, fixing.roomName)}
          onClose={() => setFixing(null)}
        />
      )}

      {recordingFor && active && (
        <PaymentDialog
          symbol={symbol}
          locale={locale}
          forSomeoneElse
          recorded={data.payments
            .filter((p) => p.roomId === recordingFor && p.status !== 'rejected')
            .map((p) => ({
              amountCents: p.amountCents,
              transferCents: p.transferCents,
              paidOn: p.paidOn,
              periodLabel: periods.find((x) => x.id === p.periodId)?.label ?? 'another bill',
            }))}
          matching={{ pickedId: active.id, bills: billsToMatch(active, billsOf(recordingFor)) }}
          title={`Record a payment from ${data.rooms.find((r) => r.id === recordingFor)?.name ?? ''}`}
          periodLabel={active.label}
          defaultAmountCents={
            result?.statements.find((s) => s.roomId === recordingFor)?.balanceCents ?? 0
          }
          onCancel={() => setRecordingFor(null)}
          onSubmit={(amount, paidOn, method, note, proof, _paidTo, parts) =>
            recordFor(recordingFor, amount, paidOn, method, note, proof, parts)
          }
        />
      )}

      {payingOn && active && (
        <PaidOnDialog household={household} period={active} onClose={() => setPayingOn(false)} />
      )}

      {notReceiving && (
        <NotReceivedDialog
          payment={notReceiving}
          roomName={data.rooms.find((r) => r.id === notReceiving.roomId)?.name ?? 'the room'}
          periodLabel={periods.find((p) => p.id === notReceiving.periodId)?.label ?? 'this bill'}
          symbol={symbol}
          onCancel={() => setNotReceiving(null)}
          onConfirm={(note) => review(notReceiving, 'rejected', note)}
        />
      )}

    </div>
  );
}

function NotReceivedDialog({
  payment,
  roomName,
  periodLabel,
  symbol,
  onCancel,
  onConfirm,
}: {
  payment: Payment;
  roomName: string;
  periodLabel: string;
  symbol: string;
  onCancel: () => void;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await onConfirm(note);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      onSubmit={submit}
      onClose={busy ? undefined : onCancel}
      header={
        <div>
          <h2 className="text-lg font-semibold leading-snug text-ink-900">
            Tell {roomName} you haven't received this?
          </h2>
          <p className="mt-0.5 text-xs text-ink-500">
            {formatMoney(payment.amountCents, symbol)} for {periodLabel}.
          </p>
        </div>
      }
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" className="flex-1" disabled={busy}>
            {busy ? 'Saving…' : 'Tell them'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-ink-600">
          {roomName} will be told the money has not arrived, and this bill goes back to unpaid for
          them. If it turns up, you can take this back.
        </p>
        <Field label="Anything to tell them (optional)">
          <input
            className={inputClass}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Can't see it. What reference did you use?"
            autoFocus={focusOnOpen}
          />
        </Field>
      </div>
    </Sheet>
  );
}

function CollectRowItem({
  row,
  backend,
  symbol,
  proofFor,
  linked,
  onOpen,
  onMarkPaid,
  notices,
}: {
  row: CollectRow;
  backend: Backend | null;
  symbol: string;
  proofFor: (paymentId: string) => Attachment | undefined;
  linked: (payment: Payment) => boolean;
  onOpen: (payment: Payment, file?: Attachment) => void;
  onMarkPaid?: () => void;
  notices: ReactNode[];
}) {
  const { statement, payments } = row;
  const notReceived = payments.some((p) => p.status === 'rejected');

  return (
    <li className="px-4 py-3 sm:px-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink-900">{statement.roomName}</p>
          <p className="mt-0.5 text-[13px]">
            {statement.settled ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <CheckIcon className="size-4 shrink-0" />
                <span>
                  Paid <span className="tabular">{formatMoney(statement.paidCents, symbol)}</span>
                  {statement.shortCents > 0 && (
                    <span className="whitespace-nowrap text-amber-700">
                      , {formatMoney(statement.shortCents, symbol)} short
                    </span>
                  )}
                </span>
              </span>
            ) : (
              <span className="text-ink-600">
                <span className="font-display font-semibold tabular text-ink-900">
                  {formatMoney(statement.balanceCents, symbol)}
                </span>{' '}
                to pay
                {statement.paidCents > 0 && `, ${formatMoney(statement.paidCents, symbol)} paid`}
                {notReceived && <span className="text-amber-700">, not received</span>}
              </span>
            )}
          </p>
        </div>
        {(payments.length > 0 || onMarkPaid) && (
          <div className="flex max-w-[10.5rem] shrink-0 flex-wrap items-center justify-end gap-1.5">
            {payments.map((payment) => {
              const proof = proofFor(payment.id);
              const ring =
                payment.status === 'rejected' ? 'rounded-lg ring-2 ring-amber-500 ring-offset-1 ring-offset-white' : '';
              return (
                <span key={payment.id} className={ring}>
                  {proof && backend ? (
                    <ProofThumb
                      backend={backend}
                      file={proof}
                      small
                      linked={linked(payment)}
                      onView={(file) => onOpen(payment, file)}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpen(payment)}
                      aria-label={`${formatMoney(payment.amountCents, symbol)} paid, no screenshot${linked(payment) ? ', one transfer for several bills' : ''}`}
                      className="relative flex h-16 w-12 flex-col items-center justify-center gap-0.5 rounded-lg bg-ink-50 text-[11px] font-medium text-ink-500 ring-1 ring-ink-200 transition hover:text-ink-900 hover:ring-ink-400 active:scale-[0.97]"
                    >
                      <ImageIcon className="size-5" />
                      None
                      {linked(payment) && <LinkMark />}
                    </button>
                  )}
                </span>
              );
            })}
            {onMarkPaid && (
              <button
                type="button"
                onClick={onMarkPaid}
                aria-label={`Record a payment from ${statement.roomName}`}
                title="Record a payment"
                className="flex h-16 w-12 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-ink-300 text-[11px] font-medium text-ink-500 transition hover:border-ink-400 hover:bg-ink-50 hover:text-ink-900 active:scale-[0.97]"
              >
                <PlusIcon className="size-5" />
                Add
              </button>
            )}
          </div>
        )}
      </div>
      {notices.length > 0 && <div className="mt-2 space-y-2">{notices}</div>}
    </li>
  );
}

function PaymentFooter({
  payment,
  roomName,
  symbol,
  locale,
  canDelete,
  paidWith,
  onNotReceived,
  onArrived,
  onDelete,
}: {
  payment: Payment;
  roomName: string;
  symbol: string;
  locale: string;
  canDelete: boolean;
  paidWith?: ReactNode;
  onNotReceived: () => void;
  onArrived: () => void;
  onDelete: () => void;
}) {
  const rejected = payment.status === 'rejected';
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-500">
        {roomName} · <span className="tabular">{formatMoney(payment.amountCents, symbol)}</span> ·{' '}
        {formatDate(payment.paidOn, locale)}
        {rejected && <span className="font-medium text-amber-700"> · Not received</span>}
        {(payment.method || payment.note) && (
          <span className="block">{[payment.method, payment.note].filter(Boolean).join(' · ')}</span>
        )}
        {rejected && payment.reviewNote && <span className="block">You told them: “{payment.reviewNote}”</span>}
      </p>
      {paidWith}
      <div className="flex items-center justify-between gap-2">
        {canDelete ? (
          <Button variant="danger" onClick={onDelete}>
            <TrashIcon className="size-[18px]" />
            Delete
          </Button>
        ) : (
          <span />
        )}
        {rejected ? (
          <Button onClick={onArrived}>
            <UndoIcon className="size-[18px]" />
            It arrived
          </Button>
        ) : (
          <Button onClick={onNotReceived}>
            <AlertIcon className="size-[18px]" />
            Not received…
          </Button>
        )}
      </div>
    </div>
  );
}

function PaidOnCard({
  period,
  parts,
  collectedCents,
  collectibleCents,
  outstandingCents,
  landlord,
  receipt,
  backend,
  symbol,
  locale,
  canRecord,
  canRemove,
  onRecord,
  onRemove,
  onView,
}: {
  period: Household['periods'][number];
  parts: HousePart[];
  collectedCents: number;
  collectibleCents: number;
  outstandingCents: number;
  landlord: string;
  receipt?: Attachment;
  backend: Backend | null;
  symbol: string;
  locale: string;
  canRecord: boolean;
  canRemove: boolean;
  onRecord: () => void;
  onRemove: () => void;
  onView: (file: Attachment) => void;
}) {
  const settlement = period.settlement;
  const gap = settlement
    ? paidOnGap(settlement.amountCents, collectibleCents, collectedCents, outstandingCents)
    : null;

  return (
    <Card title={landlord}>
      <div className="space-y-3 px-4 py-4 sm:px-5">
        {settlement ? (
          <>
            <LandlordRow
              paid
              receipt={receipt}
              backend={backend}
              onView={onView}
              text={
                <>
                  <span className="block font-semibold text-ink-900">
                    {settlement.paidTo === landlord
                      ? `Paid ${formatMoney(settlement.amountCents, symbol)}`
                      : `${formatMoney(settlement.amountCents, symbol)} to ${settlement.paidTo}`}
                  </span>
                  <span className="block text-xs text-ink-500">
                    {formatDate(settlement.paidOn, locale)}
                    {settlement.method && `, ${settlement.method}`}
                    {settlement.note && `. ${settlement.note}`}
                  </span>
                </>
              }
            />
            {gap && gap.overCents > 0 && (
              <p className="text-xs font-medium text-amber-700">
                {formatMoney(gap.overCents, symbol)} more than the bill.
              </p>
            )}
            {gap && gap.toComeInCents > 0 && (
              <p className="text-xs text-ink-600">
                {formatMoney(gap.toComeInCents, symbol)} still to come in from the house.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ShareButtons
                message={paidOnMessage({
                  label: period.label,
                  parts,
                  paidTo: settlement.paidTo,
                  amountCents: settlement.amountCents,
                  symbol,
                  url: window.location.origin,
                })}
              />
              {canRemove && (
                <Button variant="ghost" onClick={onRemove}>
                  Remove
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm text-ink-600">
                <HouseIcon className="size-[18px] text-ink-400" />
                Not paid yet.
              </p>
            </div>
            {canRecord && (
              <Button variant="primary" onClick={onRecord}>
                I've paid it
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
