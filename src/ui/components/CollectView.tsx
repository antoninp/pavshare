/** Chasing the money, both ways round. */

import { useMemo, useState } from 'react';
import { formatMoney } from '../../domain/money';
import type { Attachment, Payment } from '../../domain/types';
import { newId } from '../../storage';
import { billFileName } from '../../storage/fileChunks';
import type { Household } from '../useHousehold';
import FilePreview from './FilePreview';
import PaymentDialog from './PaymentDialog';
import ShareButtons from './ShareButtons';
import Sheet, { focusOnOpen } from './Sheet';
import { houseParts, paidOnMessage, type HousePart } from '../../domain/shareMessage';
import { Badge, Banner, Button, Card, Empty, Field, formatDate, inputClass } from './primitives';

const DEFAULT_PAYEE = 'Example Property';

const CHIP = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition';
const PROOF_CHIP = `${CHIP} bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800`;
const ADD_PROOF_CHIP = `${CHIP} cursor-pointer bg-ink-100 text-ink-500 hover:bg-ink-200 hover:text-ink-700`;

export default function CollectView({ household }: { household: Household }) {
  const { data, periods, resultsById, backend, auth, access, collects } = household;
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
  const [removing, setRemoving] = useState<Payment | null>(null);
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
      periods
        .flatMap((p) => (p.settlement ? [p.settlement] : []))
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0]?.paidTo ?? DEFAULT_PAYEE,
    [periods],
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

  const putBackToUnchecked = async (payment: Payment) => {
    if (!backend) return;
    const { reviewedBy: _by, reviewedAt: _at, reviewNote: _note, ...rest } = payment;
    await backend.savePayment({ ...rest, status: 'claimed' });
    setRemoving(null);
  };

  const markReceived = async (payments: Payment[]) => {
    if (!backend) return;
    for (const payment of payments) await review(payment, 'confirmed');
  };

  const deletePayment = async (payment: Payment) => {
    if (!backend) return;
    await backend.deletePayment(payment.id);
    setRemoving(null);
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
        <Banner tone="info">Publish a period first and it will show up here to collect.</Banner>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="collect-bill" className="text-xs font-medium text-ink-500">
              Bill
            </label>
            <select
              id="collect-bill"
              className={`${inputClass} w-auto min-w-0 max-w-full py-1.5`}
              value={active.id}
              onChange={(e) => setPeriodId(e.target.value)}
            >
              {collectable.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <PaidOnCard
            period={active}
            parts={result ? houseParts(result, data.houses) : []}
            collectedCents={result?.collectedCents ?? 0}
            uncheckedCents={result?.uncheckedCents ?? 0}
            collectibleCents={result?.collectibleCents ?? 0}
            receipt={data.attachments.find((a) => a.periodId === active.id && a.receipt)}
            symbol={symbol}
            locale={locale}
            canRecord={access.runBills}
            canRemove={access.unlocked}
            onRecord={() => setPayingOn(true)}
            onRemove={() => void removePaidOn()}
            onView={setPreview}
          />

          <Card
            title="Who owes what"
            subtitle={
              result
                ? `${formatMoney(result.collectedCents, symbol)} of ${formatMoney(result.collectibleCents, symbol)} collected.` +
                  (uncheckedHere.length > 0
                    ? ` ${formatMoney(result.uncheckedCents, symbol)} of that is not checked yet.`
                    : '')
                : undefined
            }
            actions={
              uncheckedHere.length > 1 && (
                <Button onClick={() => void markReceived(uncheckedHere)}>
                  Mark all as received
                </Button>
              )
            }
          >
            {!result || result.statements.length === 0 ? (
              <Empty>Nothing to collect for this bill.</Empty>
            ) : (
              <ul className="divide-y divide-ink-100">
                {result.statements.map((statement) => {
                  const theirs = uncheckedHere.filter((p) => p.roomId === statement.roomId);
                  const mine = recorded.filter((p) => p.roomId === statement.roomId);
                  const proof = mine.map((p) => proofFor(p.id)).find(Boolean);
                  const settled = statement.balanceCents <= 0;
                  return (
                    <li key={statement.roomId} className="px-4 py-3 sm:px-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-ink-900">
                          {statement.roomName}
                        </span>
                        {statement.paidCents > 0 && !settled && (
                          <span className="shrink-0 text-xs text-ink-400">
                            {formatMoney(statement.paidCents, symbol)} paid so far
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`font-semibold tabular ${
                            settled ? 'text-ink-400' : 'text-ink-900'
                          }`}
                        >
                          {formatMoney(
                            settled ? statement.paidCents : statement.balanceCents,
                            symbol,
                          )}
                        </span>
                        {settled && (
                          <Badge tone="green">
                            {theirs.length > 0 ? 'paid' : 'received'}
                          </Badge>
                        )}
                        {proof && (
                          <button
                            type="button"
                            title={proof.name}
                            onClick={() => setPreview(proof)}
                            className={PROOF_CHIP}
                          >
                            <span aria-hidden>🧾</span>
                            Proof
                          </button>
                        )}
                        </div>
                        <div className="flex w-24 shrink-0 justify-end">
                          {!settled ? (
                            <Button
                              className="w-full"
                              onClick={() => setRecordingFor(statement.roomId)}
                            >
                              Mark paid
                            </Button>
                          ) : theirs.length > 0 ? (
                            <Button
                              variant="primary"
                              className="w-full"
                              onClick={() => void markReceived(theirs)}
                            >
                              Received
                            </Button>
                          ) : (
                            access.unlocked &&
                            mine.length > 0 && (
                              <Button
                                variant="ghost"
                                className="w-full"
                                onClick={() => setRemoving(mine[0]!)}
                              >
                                ✕
                              </Button>
                            )
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Payments recorded" subtitle={`Against ${active.label}, most recent first.`}>
            {proofError && (
              <div className="px-4 pt-3 sm:px-5">
                <Banner tone="error">{proofError}</Banner>
              </div>
            )}
            {recorded.length === 0 ? (
              <Empty>No payments against this bill yet.</Empty>
            ) : (
              <ul className="divide-y divide-ink-100">
                {recorded.map((payment) => {
                  const room = data.rooms.find((r) => r.id === payment.roomId);
                  return (
                    <li
                      key={payment.id}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-ink-800">{room?.name ?? '—'}</span>
                        <span className="ml-2 text-xs text-ink-500">
                          {formatDate(payment.paidOn, locale)}
                          {payment.method && ` · ${payment.method}`}
                        </span>
                        {payment.note && (
                          <p className="truncate text-xs text-ink-500">{payment.note}</p>
                        )}
                        {payment.reviewNote && (
                          <p className="truncate text-xs text-ink-500">
                            Told them: “{payment.reviewNote}”
                          </p>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="tabular text-ink-700">
                          {formatMoney(payment.amountCents, symbol)}
                        </span>
                        {payment.status === 'confirmed' && <Badge tone="green">received</Badge>}
                        {payment.status === 'claimed' && (
                          <Badge tone="neutral">not checked</Badge>
                        )}
                        {payment.status === 'rejected' && <Badge tone="amber">not received</Badge>}
                        {proofFor(payment.id) ? (
                          <button
                            type="button"
                            title={proofFor(payment.id)!.name}
                            onClick={() => setPreview(proofFor(payment.id)!)}
                            className={PROOF_CHIP}
                          >
                            <span aria-hidden>🧾</span>
                            Proof
                          </button>
                        ) : (
                          access.runBills && (
                            <label
                              title="Keep a screenshot of this payment"
                              className={ADD_PROOF_CHIP}
                            >
                              <span aria-hidden>＋</span>
                              Add proof
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                className="sr-only"
                                onChange={(event) => {
                                  const file = event.target.files?.[0];
                                  event.target.value = '';
                                  if (file) void addProof(payment, file);
                                }}
                              />
                            </label>
                          )
                        )}
                        </div>
                      </div>
                      <div className="flex w-10 shrink-0 justify-end">
                        {access.unlocked && (
                          <Button
                            variant="ghost"
                            className="w-full"
                            onClick={() => setRemoving(payment)}
                          >
                            ✕
                          </Button>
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

      {access.runBills && <PayMeCard household={household} />}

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

      {removing && (
        <RemovePaymentDialog
          payment={removing}
          roomName={data.rooms.find((r) => r.id === removing.roomId)?.name ?? 'the room'}
          symbol={symbol}
          locale={locale}
          onCancel={() => setRemoving(null)}
          onNotReceived={() => {
            setRemoving(null);
            setNotReceiving(removing);
          }}
          onPutBack={() => putBackToUnchecked(removing)}
          onDelete={() => deletePayment(removing)}
        />
      )}
    </div>
  );
}

function RemovePaymentDialog({
  payment,
  roomName,
  symbol,
  locale,
  onCancel,
  onNotReceived,
  onPutBack,
  onDelete,
}: {
  payment: Payment;
  roomName: string;
  symbol: string;
  locale: string;
  onCancel: () => void;
  onNotReceived: () => void;
  onPutBack: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  const run = (action: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const choiceClass =
    'w-full rounded-xl border border-ink-200 px-4 py-3 text-left transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <Sheet
      header={
        <div>
          <h2 className="text-base font-semibold text-ink-900">
            {roomName}'s payment of {formatMoney(payment.amountCents, symbol)}
          </h2>
          <p className="mt-0.5 text-xs text-ink-500">
            Recorded {formatDate(payment.paidOn, locale)}
            {payment.method && ` · ${payment.method}`}
          </p>
        </div>
      }
      footer={
        <Button className="w-full" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      }
    >
      <div className="space-y-2">
        {payment.status !== 'claimed' && (
          <button type="button" className={choiceClass} disabled={busy} onClick={run(onPutBack)}>
            <span className="block font-medium text-ink-900">Put back to not checked</span>
            <span className="mt-0.5 block text-xs text-ink-500">
              {payment.status === 'rejected' ? (
                <>
                  It counts towards the bill again, and {roomName} stops being told you haven't
                  received it.
                </>
              ) : (
                <>
                  It goes back to not checked, as though you had never ticked it off. Nothing
                  changes for {roomName} — their bill counts it either way.
                </>
              )}
            </span>
          </button>
        )}
        {payment.status === 'claimed' && (
          <button type="button" className={choiceClass} disabled={busy} onClick={onNotReceived}>
            <span className="block font-medium text-ink-900">I haven't received this</span>
            <span className="mt-0.5 block text-xs text-ink-500">
              It stops counting, {roomName} goes back to owing for this bill, and they are told —
              with a note from you if you want to give one.
            </span>
          </button>
        )}
        <button
          type="button"
          className={`${choiceClass} border-red-200 hover:bg-red-50`}
          disabled={busy}
          onClick={run(onDelete)}
        >
          <span className="block font-medium text-red-700">Delete it for good</span>
          <span className="mt-0.5 block text-xs text-ink-500">
            The record goes completely, and nothing shows that {roomName} ever said they paid. For
            a payment that should never have been recorded.
          </span>
        </button>
      </div>
    </Sheet>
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
      header={
        <div>
          <h2 className="text-base font-semibold text-ink-900">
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
          them. You can put it back to not checked later if it turns up.
        </p>
        <Field label="Anything to tell them (optional)">
          <input
            className={inputClass}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Can't see it — what reference did you use?"
            autoFocus={focusOnOpen}
          />
        </Field>
      </div>
    </Sheet>
  );
}

function PaidOnCard({
  period,
  parts,
  collectedCents,
  uncheckedCents,
  collectibleCents,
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
  collectibleCents: number;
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
    <Card
      title="Paid to the landlord"
      subtitle="Once the house's money is in, the whole bill goes on. Housemates see this on their bill."
      actions={settlement ? <Badge tone="green">paid</Badge> : <Badge tone="amber">not yet</Badge>}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        {settlement ? (
          <div className="min-w-0">
            <p className="font-medium text-ink-900">
              {formatMoney(settlement.amountCents, symbol)} to {settlement.paidTo}
            </p>
            <p className="text-xs text-ink-500">
              {formatDate(settlement.paidOn, locale)}
              {settlement.method && ` · ${settlement.method}`}
              {settlement.note && ` · ${settlement.note}`}
            </p>
            <div className="mt-3">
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
            </div>
            {collectedCents < settlement.amountCents && (
              <p className="mt-1 text-xs text-ink-600">
                {formatMoney(collectedCents, symbol)} of it collected so far —{' '}
                {formatMoney(settlement.amountCents - collectedCents, symbol)} still to come in from
                the house.
              </p>
            )}
          </div>
        ) : (
          <div>
            <p className="text-sm text-ink-600">
              Not paid yet. {formatMoney(collectedCents, symbol)} of{' '}
              {formatMoney(collectibleCents, symbol)} collected so far.
            </p>
            {uncheckedCents > 0 && (
              <p className="mt-1 text-xs text-ink-500">
                {formatMoney(uncheckedCents, symbol)} of that is housemates' word for it, not
                checked against your account yet.
              </p>
            )}
          </div>
        )}

        <div className="flex shrink-0 gap-2">
          {receipt && <Button onClick={() => onView(receipt)}>Proof</Button>}
          {!settlement && canRecord && (
            <Button variant="primary" onClick={onRecord}>
              Record paying it
            </Button>
          )}
          {settlement && canRemove && (
            <Button variant="ghost" onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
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
      subtitle="Shown on the bills you collect (Collected by, on each bill). Leave it empty to use the house's payment details."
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
