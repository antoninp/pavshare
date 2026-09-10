/** Recording a payment — used by a room saying they paid, and by the admin. */

import { useState } from 'react';
import { formatMoney, parseAmount, toDecimal } from '../../domain/money';
import { Button, Field, inputClass } from './primitives';

export default function PaymentDialog({
  symbol,
  defaultAmountCents,
  periodLabel,
  title = "Record a payment",
  onCancel,
  onSubmit,
}: {
  symbol: string;
  defaultAmountCents: number;
  periodLabel: string;
  title?: string;
  onCancel: () => void;
  onSubmit: (amountCents: number, paidOn: string, method: string, note: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(toDecimal(Math.max(0, defaultAmountCents)));
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('Bank transfer');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const cents = parseAmount(amount);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cents <= 0) return;
    setBusy(true);
    try {
      await onSubmit(cents, paidOn, method, note);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink-900/40 p-0 sm:items-center sm:p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        style={{ paddingBottom: 'calc(var(--sab) + 1.25rem)' }}
      >
        <h2 className="text-base font-semibold text-ink-900">{title}</h2>
        <p className="mt-0.5 text-xs text-ink-500">For {periodLabel}.</p>

        <div className="mt-4 space-y-3">
          <Field label={`Amount (${symbol})`}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </Field>
          <Field label="Date paid">
            <input
              className={inputClass}
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          </Field>
          <Field label="How">
            <input
              className={inputClass}
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              placeholder="Bank transfer, cash…"
            />
          </Field>
          <Field label="Note (optional)">
            <input
              className={inputClass}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Reference used, or anything worth remembering"
            />
          </Field>
        </div>

        <div className="mt-5 flex gap-2">
          <Button className="flex-1" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="flex-1" disabled={busy || cents <= 0}>
            {busy ? 'Saving…' : `Record ${formatMoney(cents, symbol)}`}
          </Button>
        </div>
      </form>
    </div>
  );
}
