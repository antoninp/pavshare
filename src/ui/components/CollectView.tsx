/** Chasing the money, both ways round. */

import { useMemo, useState, type ReactNode } from 'react';
import type { RoomStatement } from '../../domain/calc';
import { formatMoney } from '../../domain/money';
import type { Attachment, Payment } from '../../domain/types';
import { newId } from '../../storage';
import type { Backend } from '../../storage/backend';
import { billFileName } from '../../storage/fileChunks';
import type { Household } from '../useHousehold';
import FilePreview from './FilePreview';
import PaymentDialog from './PaymentDialog';
import PaymentRow from './PaymentRow';
import { AddProofTile, LandlordRow, ProofThumb } from './proof';
import ShareButtons from './ShareButtons';
import Sheet, { focusOnOpen } from './Sheet';
import { houseParts, paidOnMessage, type HousePart } from '../../domain/shareMessage';
import {
  AlertIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronRightIcon,
  HouseIcon,
  MoreIcon,
  TrashIcon,
  UndoIcon,
} from './icons';
import { Banner, BillName, Button, Card, Empty, Field, formatDate, IconButton, inputClass } from './primitives';
import { BillMark } from './utilityColors';

const DEFAULT_PAYEE = 'Example Property';

export default function CollectView({ household }: { household: Household }) {
  const { data, periods, resultsById, backend, auth, access, collects, collectorOf, myRoomId, lookOf } = household;
  const symbol = data.settings.currencySymbol;
  const locale = data.settings.locale;
  const collectable = useMemo(
    () =>
      periods
        .filter((p) => p.status !== 'draft')
        .sort((a, b) => Number(collects(b)) - Number(collects(a))),
    [periods, collects],
  );
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [recordingFor, setRecordingFor] = useState<string | null>(null);
  const [payingOn, setPayingOn] = useState(false);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [notReceiving, setNotReceiving] = useState<Payment | null>(null);
  const [roomOpen, setRoomOpen] = useState<string | null>(null);
  const [acting, setActing] = useState<Payment | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);

  const active = collectable.find((p) => p.id === periodId) ?? collectable[0];
  const result = active ? resultsById.get(active.id) : undefined;

  const uncheckedByPeriod = useMemo(() => {
    const byPeriod = new Map<string, Payment[]>();
    for (const payment of data.payments) {
      if (payment.status !== 'claimed') continue;
      const period = periods.find((x) => x.id === payment.periodId);
      if (!period || !collects(period)) continue;
      byPeriod.set(payment.periodId, [...(byPeriod.get(payment.periodId) ?? []), payment]);
    }
    return byPeriod;
  }, [data.payments, periods, collects]);

  const uncheckedHere = (active && uncheckedByPeriod.get(active.id)) || [];

  const recorded = useMemo(
    () =>
      data.payments
        .filter((p) => p.periodId === active?.id)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)),
    [data.payments, active?.id],
  );

  const lastPayee = useMemo(
    () =>
      data.settings.landlord?.trim() ||
      (periods
        .flatMap((p) => (p.settlement ? [p.settlement] : []))
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0]?.paidTo ??
        DEFAULT_PAYEE),
    [periods, data.settings.landlord],
  );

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

  const backToRoom = (payment: Payment) => {
    setActing(null);
    setNotReceiving(null);
    setRoomOpen(payment.roomId);
  };

  const putBackToUnchecked = async (payment: Payment) => {
    if (!backend) return;
    const { reviewedBy: _by, reviewedAt: _at, reviewNote: _note, ...rest } = payment;
    await backend.savePayment({ ...rest, status: 'claimed' });
  };

  const markReceived = async (payments: Payment[]) => {
    if (!backend) return;
    for (const payment of payments) await review(payment, 'confirmed');
  };

  const deletePayment = async (payment: Payment) => {
    if (!backend) return;
    const room = data.rooms.find((r) => r.id === payment.roomId)?.name ?? 'the room';
    if (
      !confirm(
        `Delete ${room}'s payment of ${formatMoney(payment.amountCents, symbol)}?\n\nNothing will show they ever said they paid it. To say it never arrived, choose "Not received" instead.`,
      )
    ) {
      return;
    }
    await backend.deletePayment(payment.id);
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

  const recordFor = async (
    roomId: string,
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof?: File,
  ) => {
    if (!backend || !active) return;
    const now = new Date().toISOString();
    const uid = auth.user?.uid ?? 'unknown';
    const payment: Payment = {
      id: newId('pay'),
      periodId: active.id,
      roomId,
      amountCents,
      paidOn,
      method: method || undefined,
      note: note || undefined,
      status: 'confirmed',
      recordedBy: uid,
      recordedAt: now,
      reviewedBy: uid,
      reviewedAt: now,
    };
    await backend.savePayment(payment);

    if (proof) {
      const room = data.rooms.find((r) => r.id === roomId)?.name ?? 'Room';
      const taken = data.attachments.map((a) => a.name);
      const named = new File([proof], billFileName(room + ' paid ' + active.label, proof.name, taken), {
        type: proof.type,
      });
      await backend.addAttachment(active.id, named, { paymentId: payment.id });
    }

    setRecordingFor(null);
  };

  const recordPaidOn = async (
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof: File | undefined,
    paidTo: string,
  ) => {
    if (!backend || !active) return;
    if (proof) {
      const taken = data.attachments.map((a) => a.name);
      const named = new File([proof], billFileName(`${active.label} paid to ${paidTo}`, proof.name, taken), {
        type: proof.type,
      });
      await backend.addAttachment(active.id, named, { receipt: true });
    }
    const now = new Date().toISOString();
    await backend.savePeriod({
      ...active,
      settlement: {
        paidTo,
        amountCents,
        paidOn,
        method: method || undefined,
        note: note || undefined,
        recordedBy: auth.user?.uid ?? 'unknown',
        recordedAt: now,
      },
      updatedAt: now,
    });
    setPayingOn(false);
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
          <div>
            <p className="px-1 text-[13px] font-medium text-ink-500">Collecting for</p>
            <div
              role="radiogroup"
              aria-label="Bill"
              className="-mx-4 mt-2 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
            >
              {collectable.map((p) => {
                const on = p.id === active.id;
                const r = resultsById.get(p.id);
                const waiting = (r?.outstandingCents ?? 0) > 0 || (uncheckedByPeriod.get(p.id)?.length ?? 0) > 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPeriodId(p.id)}
                    className={`flex shrink-0 snap-start items-center gap-2 rounded-full py-2 pl-2 pr-3.5 text-sm font-semibold transition ${
                      on
                        ? 'bg-ink-900 text-white'
                        : 'bg-white text-ink-700 ring-1 ring-inset ring-ink-200 hover:ring-ink-300'
                    }`}
                  >
                    <BillMark look={lookOf(p)} size="sm" round />
                    <span>
                      <BillName label={p.label} locale={locale} />
                    </span>
                    {waiting && (
                      <span
                        className={`size-2 rounded-full ${on ? 'bg-amber-400' : 'bg-amber-500'}`}
                        aria-label="still collecting"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-6 lg:space-y-0">
            <div className="space-y-4">
              <section className="overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
                <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2.5 px-4 pb-4 pt-4 sm:px-5">
                  <div className="min-w-0">
                    <h2 className="text-[17px] font-semibold leading-snug text-ink-900">Who owes what</h2>
                    {result && (
                      <p className="mt-0.5 text-[13px] text-ink-500">
                        <span className="font-display text-[15px] font-semibold tabular text-ink-900">
                          {formatMoney(result.collectedCents, symbol)}
                        </span>{' '}
                        of <span className="tabular">{formatMoney(result.collectibleCents, symbol)}</span>{' '}
                        in
                      </p>
                    )}
                  </div>
                  {uncheckedHere.length > 1 && (
                    <Button onClick={() => void markReceived(uncheckedHere)}>
                      <CheckIcon className="size-[18px]" />
                      All received
                    </Button>
                  )}
                </header>

                {result && result.collectibleCents > 0 && (
                  <div className="px-4 pb-4 sm:px-5" aria-hidden>
                    <div className="flex h-2.5 gap-[3px]">
                      {result.statements
                        .filter((s) => s.totalDueCents > 0)
                        .map((s) => {
                          const paid = Math.min(s.paidCents + s.keptCents, s.totalDueCents);
                          const checked = Math.max(0, paid - s.uncheckedCents);
                          return (
                            <span
                              key={s.roomId}
                              title={s.roomName}
                              className="flex h-full min-w-1 overflow-hidden rounded-full bg-ink-100"
                              style={{ flexGrow: s.totalDueCents }}
                            >
                              <span className="h-full bg-emerald-600" style={{ width: `${(checked / s.totalDueCents) * 100}%` }} />
                              <span className="h-full bg-emerald-300" style={{ width: `${((paid - checked) / s.totalDueCents) * 100}%` }} />
                            </span>
                          );
                        })}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px] bg-emerald-600" />
                        Received
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px] bg-emerald-300" />
                        Not checked yet
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px] bg-ink-100 ring-1 ring-inset ring-ink-200" />
                        Owes
                      </span>
                    </div>
                  </div>
                )}

                {!result || result.statements.length === 0 ? (
                  <Empty>Nothing to collect for this bill.</Empty>
                ) : (
                  <ul className="divide-y divide-ink-100 border-t border-ink-100">
                    {result.statements.map((statement) => {
                      const theirs = uncheckedHere.filter((p) => p.roomId === statement.roomId);
                      const settled = statement.balanceCents <= 0;
                      const notReceived = recorded.filter(
                        (p) => p.roomId === statement.roomId && p.status === 'rejected',
                      ).length;
                      return (
                        <li key={statement.roomId} className="flex items-center gap-2 pr-4 sm:pr-5">
                          <button
                            type="button"
                            onClick={() => setRoomOpen(statement.roomId)}
                            className="group flex min-w-0 flex-1 items-center gap-1 py-3 pl-4 text-left sm:pl-5"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold text-ink-900">
                                {statement.roomName}
                              </span>
                              <span className="mt-0.5 block text-[13px]">
                                {!settled ? (
                                  <span className="text-ink-600">
                                    Owes{' '}
                                    <span className="font-display font-semibold tabular text-ink-900">
                                      {formatMoney(statement.balanceCents, symbol)}
                                    </span>
                                    {statement.paidCents > 0 &&
                                      `, ${formatMoney(statement.paidCents, symbol)} paid`}
                                  </span>
                                ) : theirs.length > 0 ? (
                                  <span className="text-ink-600">
                                    Paid{' '}
                                    <span className="font-display font-semibold tabular text-ink-900">
                                      {formatMoney(statement.paidCents, symbol)}
                                    </span>
                                    , not checked yet
                                  </span>
                                ) : statement.keptCents > 0 ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                    <CheckIcon className="size-4" />
                                    {statement.roomId === myRoomId
                                      ? 'Your own share'
                                      : `${collectorOf(active).name ?? 'The collector'}'s own share`}{' '}
                                    <span className="tabular">{formatMoney(statement.totalDueCents, symbol)}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                    <CheckIcon className="size-4" />
                                    Received{' '}
                                    <span className="tabular">{formatMoney(statement.paidCents, symbol)}</span>
                                  </span>
                                )}
                                {notReceived > 0 && (
                                  <span className="block text-xs text-amber-700">
                                    {notReceived === 1 ? 'A payment' : `${notReceived} payments`} not
                                    received
                                  </span>
                                )}
                              </span>
                            </span>
                            <ChevronRightIcon className="size-[18px] shrink-0 text-ink-300 transition group-hover:text-ink-500" />
                          </button>
                          <div className="flex w-[6.5rem] shrink-0 justify-end">
                            {!settled ? (
                              <Button className="w-full" onClick={() => setRecordingFor(statement.roomId)}>
                                Mark paid
                              </Button>
                            ) : theirs.length > 0 ? (
                              <Button variant="primary" className="w-full" onClick={() => void markReceived(theirs)}>
                                Received
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <div className="space-y-4">
              <PaidOnCard
                period={active}
                parts={result ? houseParts(result, data.houses) : []}
                collectedCents={result?.collectedCents ?? 0}
                uncheckedCents={result?.uncheckedCents ?? 0}
                receipt={data.attachments.find((a) => a.periodId === active.id && a.receipt)}
                symbol={symbol}
                locale={locale}
                canRecord={access.runBills}
                canRemove={access.unlocked}
                onRecord={() => setPayingOn(true)}
                onRemove={() => void removePaidOn()}
                onView={setPreview}
              />
              {access.runBills && <PayMeCard household={household} />}
            </div>
          </div>
        </>
      )}

      {!active && access.runBills && <PayMeCard household={household} />}

      {roomOpen && active && result && backend && (() => {
        const statement = result.statements.find((s) => s.roomId === roomOpen);
        if (!statement) return null;
        return (
          <RoomPaymentsSheet
            roomName={statement.roomName}
            periodLabel={active.label}
            statement={statement}
            payments={recorded.filter((p) => p.roomId === roomOpen)}
            emptyNote={
              statement.keptCents === 0
                ? undefined
                : statement.roomId === myRoomId
                  ? 'Nothing to pay. You collect this bill.'
                  : collectorOf(active).name
                    ? `Nothing to pay. ${collectorOf(active).name} collects this bill.`
                    :
                      'Nothing to pay.'
            }
            symbol={symbol}
            locale={locale}
            backend={backend}
            canAddProof={access.runBills}
            proofFor={proofFor}
            proofError={proofError}
            onAddProof={(payment, file) => void addProof(payment, file)}
            onView={setPreview}
            onReceived={(payment) => void review(payment, 'confirmed')}
            onMore={(payment) => {
              setRoomOpen(null);
              setActing(payment);
            }}
            onMarkPaid={() => {
              setRoomOpen(null);
              setRecordingFor(roomOpen);
            }}
            onClose={() => setRoomOpen(null)}
          />
        );
      })()}

      {preview && backend && (
        <FilePreview backend={backend} file={preview} onClose={() => setPreview(null)} />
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
              paidOn: p.paidOn,
              periodLabel: periods.find((x) => x.id === p.periodId)?.label ?? 'another bill',
            }))}
          title={`Record a payment from ${data.rooms.find((r) => r.id === recordingFor)?.name ?? ''}`}
          periodLabel={active.label}
          defaultAmountCents={
            result?.statements.find((s) => s.roomId === recordingFor)?.balanceCents ?? 0
          }
          onCancel={() => setRecordingFor(null)}
          onSubmit={(amount, paidOn, method, note, proof) =>
            recordFor(recordingFor, amount, paidOn, method, note, proof)
          }
        />
      )}

      {payingOn && active && (
        <PaymentDialog
          symbol={symbol}
          locale={locale}
          title="Record paying the bill"
          periodLabel={active.label}
          paidTo={lastPayee}
          defaultAmountCents={result?.collectibleCents ?? 0}
          onCancel={() => setPayingOn(false)}
          onSubmit={recordPaidOn}
        />
      )}

      {acting && (
        <PaymentActionsSheet
          payment={acting}
          roomName={data.rooms.find((r) => r.id === acting.roomId)?.name ?? 'The room'}
          symbol={symbol}
          locale={locale}
          canDelete={access.unlocked}
          onReceived={() => void review(acting, 'confirmed').then(() => backToRoom(acting))}
          onNotReceived={() => {
            setActing(null);
            setNotReceiving(acting);
          }}
          onNotChecked={() => void putBackToUnchecked(acting).then(() => backToRoom(acting))}
          onDelete={() => void deletePayment(acting).then(() => backToRoom(acting))}
          onClose={() => backToRoom(acting)}
        />
      )}

      {notReceiving && (
        <NotReceivedDialog
          payment={notReceiving}
          roomName={data.rooms.find((r) => r.id === notReceiving.roomId)?.name ?? 'the room'}
          periodLabel={periods.find((p) => p.id === notReceiving.periodId)?.label ?? 'this bill'}
          symbol={symbol}
          onCancel={() => backToRoom(notReceiving)}
          onConfirm={(note) => review(notReceiving, 'rejected', note).then(() => backToRoom(notReceiving))}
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
          them. If it turns up, you can still mark it received.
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

function RoomPaymentsSheet({
  backend,
  roomName,
  periodLabel,
  statement,
  payments,
  emptyNote = 'No payments yet.',
  symbol,
  locale,
  canAddProof,
  proofFor,
  proofError,
  onAddProof,
  onView,
  onReceived,
  onMore,
  onMarkPaid,
  onClose,
}: {
  backend: Backend;
  roomName: string;
  periodLabel: string;
  statement: RoomStatement;
  payments: Payment[];
  emptyNote?: string;
  symbol: string;
  locale: string;
  canAddProof: boolean;
  proofFor: (paymentId: string) => Attachment | undefined;
  proofError: string | null;
  onAddProof: (payment: Payment, file: File) => void;
  onView: (file: Attachment) => void;
  onReceived: (payment: Payment) => void;
  onMore: (payment: Payment) => void;
  onMarkPaid: () => void;
  onClose: () => void;
}) {
  const owing = statement.balanceCents > 0;

  return (
    <Sheet
      onClose={onClose}
      header={
        <>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold leading-snug text-ink-900">{roomName}</h2>
            <p className="mt-0.5 text-xs text-ink-500">{periodLabel}</p>
          </div>
          <Button onClick={onClose}>Close</Button>
        </>
      }
      footer={
        owing ? (
          <Button variant="primary" className="w-full" onClick={onMarkPaid}>
            Mark paid
          </Button>
        ) : undefined
      }
    >
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-xs text-ink-500">Their share</dt>
          <dd className="mt-0.5 font-display font-semibold tabular text-ink-900">
            {formatMoney(statement.totalDueCents, symbol)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Paid</dt>
          <dd className="mt-0.5 font-display font-semibold tabular text-ink-900">
            {formatMoney(statement.paidCents + statement.keptCents, symbol)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">Owes</dt>
          <dd
            className={`mt-0.5 font-display font-semibold tabular ${owing ? 'text-ink-900' : 'text-emerald-700'}`}
          >
            {formatMoney(Math.max(0, statement.balanceCents), symbol)}
          </dd>
        </div>
      </dl>

      {proofError && (
        <div className="mt-4">
          <Banner tone="error">{proofError}</Banner>
        </div>
      )}

      {payments.length === 0 ? (
        <p className="mt-6 text-center text-sm text-ink-500">{emptyNote}</p>
      ) : (
        <ul className="-mx-5 mt-4 divide-y divide-ink-100 border-t border-ink-100">
          {payments.map((payment) => {
            const proof = proofFor(payment.id);
            return (
              <li key={payment.id} className="px-5 py-4">
                <PaymentRow
                  payment={payment}
                  symbol={symbol}
                  locale={locale}
                  proof={
                    proof ? (
                      <ProofThumb backend={backend} file={proof} onView={onView} />
                    ) : (
                      canAddProof && <AddProofTile onFile={(file) => onAddProof(payment, file)} />
                    )
                  }
                >
                  <div className="flex items-center gap-2">
                    {payment.status === 'claimed' ? (
                      <Button variant="primary" className="flex-1" onClick={() => onReceived(payment)}>
                        <CheckIcon className="size-[18px]" />
                        Received
                      </Button>
                    ) : payment.status === 'confirmed' ? (
                      <p className="flex flex-1 items-center gap-1.5 text-sm font-semibold text-emerald-700">
                        <CheckCircleIcon className="size-[18px]" />
                        Received
                      </p>
                    ) : (
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-700">
                          <AlertIcon className="size-[18px]" />
                          Not received
                        </p>
                        {payment.reviewNote && (
                          <p className="mt-0.5 text-xs text-ink-500">You told them: “{payment.reviewNote}”</p>
                        )}
                      </div>
                    )}
                    <IconButton
                      label="More for this payment"
                      onClick={() => onMore(payment)}
                      className="ring-1 ring-inset ring-ink-200"
                    >
                      <MoreIcon className="size-5" />
                    </IconButton>
                  </div>
                </PaymentRow>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}

type Choice = { label: string; hint: string; icon: ReactNode; onChoose: () => void };

function PaymentActionsSheet({
  payment,
  roomName,
  symbol,
  locale,
  canDelete,
  onReceived,
  onNotReceived,
  onNotChecked,
  onDelete,
  onClose,
}: {
  payment: Payment;
  roomName: string;
  symbol: string;
  locale: string;
  canDelete: boolean;
  onReceived: () => void;
  onNotReceived: () => void;
  onNotChecked: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const offered: Array<Choice | false> = [
    payment.status !== 'confirmed' && {
      label: 'Received',
      hint: 'It is in your account.',
      icon: <CheckIcon className="size-5" />,
      onChoose: onReceived,
    },
    payment.status !== 'rejected' && {
      label: 'Not received…',
      hint: `Tell ${roomName} it has not arrived.`,
      icon: <AlertIcon className="size-5" />,
      onChoose: onNotReceived,
    },
    payment.status !== 'claimed' && {
      label: 'Not checked yet',
      hint: 'Back to waiting for a look.',
      icon: <UndoIcon className="size-5" />,
      onChoose: onNotChecked,
    },
  ];
  const choices = offered.filter((choice): choice is Choice => choice !== false);

  return (
    <Sheet
      onClose={onClose}
      header={
        <>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold leading-snug text-ink-900">
              {roomName}, {formatMoney(payment.amountCents, symbol)}
            </h2>
            <p className="mt-0.5 text-xs text-ink-500">Paid {formatDate(payment.paidOn, locale)}</p>
          </div>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <ul className="-mx-5 -mt-1 divide-y divide-ink-100">
        {choices.map((choice) => (
          <li key={choice.label}>
            <button
              type="button"
              onClick={choice.onChoose}
              className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-ink-50"
            >
              <span className="text-ink-500">{choice.icon}</span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink-900">{choice.label}</span>
                <span className="block text-xs text-ink-500">{choice.hint}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {canDelete && (
        <div className="mt-6 border-t border-ink-100 pt-4">
          <Button variant="danger" className="w-full" onClick={onDelete}>
            <TrashIcon className="size-[18px]" />
            Delete payment
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function PaidOnCard({
  period,
  parts,
  collectedCents,
  uncheckedCents,
  receipt,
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
  uncheckedCents: number;
  receipt?: Attachment;
  symbol: string;
  locale: string;
  canRecord: boolean;
  canRemove: boolean;
  onRecord: () => void;
  onRemove: () => void;
  onView: (file: Attachment) => void;
}) {
  const settlement = period.settlement;

  return (
    <Card title="Paid to the landlord">
      <div className="space-y-3 px-4 py-4 sm:px-5">
        {settlement ? (
          <>
            <LandlordRow
              paid
              receipt={receipt}
              onView={onView}
              text={
                <>
                  <span className="block font-semibold text-ink-900">
                    {formatMoney(settlement.amountCents, symbol)} to {settlement.paidTo}
                  </span>
                  <span className="block text-xs text-ink-500">
                    {formatDate(settlement.paidOn, locale)}
                    {settlement.method && `, ${settlement.method}`}
                    {settlement.note && `. ${settlement.note}`}
                  </span>
                </>
              }
            />
            {collectedCents < settlement.amountCents && (
              <p className="text-xs text-ink-600">
                {formatMoney(settlement.amountCents - collectedCents, symbol)} still to come in from
                the house.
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
              {uncheckedCents > 0 && (
                <p className="mt-1 text-xs text-ink-500">
                  {formatMoney(uncheckedCents, symbol)} of what is in is not checked against your
                  account yet.
                </p>
              )}
            </div>
            {canRecord && (
              <Button variant="primary" onClick={onRecord}>
                Record paying it
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

function PayMeCard({ household }: { household: Household }) {
  const { data, auth, backend } = household;
  const me = data.users.find((u) => u.uid === auth.user?.uid) ?? auth.user;
  const [text, setText] = useState(me?.payTo ?? '');
  const [saved, setSaved] = useState(false);
  if (!me || !backend) return null;

  const save = async () => {
    await backend.saveUser({ ...me, payTo: text.trim() || undefined });
    setSaved(true);
  };

  return (
    <Card
      title="How housemates pay you"
      subtitle="Shown on the bills you collect. Leave it empty to use the house's details."
    >
      <div className="space-y-2 px-4 py-4 sm:px-5">
        <textarea
          className={`${inputClass} min-h-20`}
          value={text}
          placeholder={data.settings.payTo || 'Bank account, reference to use…'}
          onChange={(e) => {
            setText(e.target.value);
            setSaved(false);
          }}
        />
        <div className="flex items-center gap-3">
          <Button onClick={() => void save()} disabled={text.trim() === (me.payTo ?? '')}>
            Save
          </Button>
          {saved && <span className="text-xs text-ink-500">Saved.</span>}
        </div>
      </div>
    </Card>
  );
}
