/** Admin: chasing the money. */

import { useMemo, useState } from 'react';
import { formatMoney } from '../../domain/money';
import type { Attachment, Payment } from '../../domain/types';
import { newId } from '../../storage';
import { billFileName } from '../../storage/fileChunks';
import { downloadAttachment } from '../download';
import type { Household } from '../useHousehold';
import PaymentDialog from './PaymentDialog';
import { Badge, Banner, Button, Card, Empty, formatDate } from './primitives';

export default function CollectView({ household }: { household: Household }) {
  const { data, periods, resultsById, backend, auth, ledgerFor, access } = household;
  const symbol = data.settings.currencySymbol;
  const collectable = useMemo(() => periods.filter((p) => p.status !== 'draft'), [periods]);
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [recordingFor, setRecordingFor] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const active = collectable.find((p) => p.id === periodId) ?? collectable[0];
  const result = active ? resultsById.get(active.id) : undefined;

  const pending = useMemo(
    () => data.payments.filter((p) => p.status === 'claimed'),
    [data.payments],
  );

  const review = async (payment: Payment, status: Payment['status']) => {
    if (!backend) return;
    await backend.savePayment({
      ...payment,
      status,
      reviewedBy: auth.user?.uid ?? 'unknown',
      reviewedAt: new Date().toISOString(),
    });
  };

  const proofFor = (paymentId: string) => data.attachments.find((a) => a.paymentId === paymentId);

  const openProof = async (file: Attachment) => {
    if (!backend) return;
    setFileError(null);
    try {
      await downloadAttachment(backend, file);
    } catch (err) {
      setFileError((err as Error)?.message ?? 'Could not fetch that file.');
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
      await backend.addAttachment(active.id, named, payment.id);
    }

    setRecordingFor(null);
  };

  if (collectable.length === 0) {
    return <Banner tone="info">Publish a period first and it will show up here to collect.</Banner>;
  }

  return (
    <div className="space-y-4">
      {fileError && <Banner tone="error">{fileError}</Banner>}

      {pending.length > 0 && (
        <Card
          title="Waiting for you"
          subtitle="Payments housemates have recorded. They only count once you confirm."
        >
          <ul className="divide-y divide-ink-100">
            {pending.map((payment) => {
              const room = data.rooms.find((r) => r.id === payment.roomId);
              const period = periods.find((p) => p.id === payment.periodId);
              return (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-ink-900">
                      {room?.name ?? 'Unknown room'} ·{' '}
                      <span className="tabular">{formatMoney(payment.amountCents, symbol)}</span>
                    </div>
                    <p className="truncate text-xs text-ink-500">
                      {period?.label ?? 'unknown period'} ·{' '}
                      {formatDate(payment.paidOn, data.settings.locale)}
                      {payment.method && ` · ${payment.method}`}
                      {payment.note && ` · ${payment.note}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {proofFor(payment.id) && (
                      <Button onClick={() => void openProof(proofFor(payment.id)!)}>
                        Screenshot
                      </Button>
                    )}
                    <Button variant="danger" onClick={() => void review(payment, 'rejected')}>
                      Not received
                    </Button>
                    <Button variant="primary" onClick={() => void review(payment, 'confirmed')}>
                      Confirm
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card
        title="Who owes what"
        subtitle={
          result
            ? `${formatMoney(result.collectedCents, symbol)} of ${formatMoney(result.collectibleCents, symbol)} collected.`
            : undefined
        }
        actions={
          <select
            className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-sm"
            value={active?.id ?? ''}
            onChange={(e) => setPeriodId(e.target.value)}
          >
            {collectable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        }
      >
        {!result || result.statements.length === 0 ? (
          <Empty>Nothing to collect for this period.</Empty>
        ) : (
          <ul className="divide-y divide-ink-100">
            {result.statements.map((statement) => {
              const overall = ledgerFor(statement.roomId).balanceCents;
              return (
                <li
                  key={statement.roomId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink-900">{statement.roomName}</span>
                      {statement.balanceCents <= 0 ? (
                        <Badge tone="green">paid</Badge>
                      ) : statement.pendingCents > 0 ? (
                        <Badge tone="amber">claim to confirm</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-ink-500">
                      owes {formatMoney(statement.totalDueCents, symbol)}
                      {statement.paidCents > 0 &&
                        ` · paid ${formatMoney(statement.paidCents, symbol)}`}
                      {overall !== statement.balanceCents &&
                        ` · ${formatMoney(overall, symbol)} across all months`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-semibold tabular ${
                        statement.balanceCents > 0 ? 'text-ink-900' : 'text-emerald-600'
                      }`}
                    >
                      {formatMoney(statement.balanceCents, symbol)}
                    </span>
                    {statement.balanceCents > 0 && (
                      <Button onClick={() => setRecordingFor(statement.roomId)}>Mark paid</Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Payments recorded" subtitle="Most recent first.">
        {data.payments.length === 0 ? (
          <Empty>No payments yet.</Empty>
        ) : (
          <ul className="divide-y divide-ink-100">
            {[...data.payments]
              .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
              .slice(0, 30)
              .map((payment) => {
                const room = data.rooms.find((r) => r.id === payment.roomId);
                const period = periods.find((p) => p.id === payment.periodId);
                return (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-ink-800">{room?.name ?? '—'}</span>
                      <span className="ml-2 text-xs text-ink-500">
                        {period?.label} · {formatDate(payment.paidOn, data.settings.locale)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular text-ink-700">
                        {formatMoney(payment.amountCents, symbol)}
                      </span>
                      {payment.status === 'confirmed' && <Badge tone="green">confirmed</Badge>}
                      {payment.status === 'claimed' && <Badge tone="amber">unconfirmed</Badge>}
                      {payment.status === 'rejected' && <Badge tone="red">rejected</Badge>}
                      {proofFor(payment.id) && (
                        <Button
                          variant="ghost"
                          onClick={() => void openProof(proofFor(payment.id)!)}
                        >
                          Screenshot
                        </Button>
                      )}
                      {access.unlocked && (
                        <Button
                          variant="ghost"
                          onClick={() => {
                            if (confirm('Delete this payment record?')) {
                              void backend?.deletePayment(payment.id);
                            }
                          }}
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

      {recordingFor && active && (
        <PaymentDialog
          symbol={symbol}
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
    </div>
  );
}
