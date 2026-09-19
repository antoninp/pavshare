/** Recording a payment. */

import { useState } from 'react';
import { formatMoney, parseAmount, toDecimal } from '../../domain/money';
import { Banner, Button, Field, inputClass } from './primitives';
import Sheet, { focusOnOpen } from './Sheet';

export default function PaymentDialog({
  symbol,
  defaultAmountCents,
  periodLabel,
  title = "Record a payment",
  notice,
  paidTo,
  rooms,
  onCancel,
  onSubmit,
}: {
  symbol: string;
  defaultAmountCents: number;
  periodLabel: string;
  title?: string;
  notice?: React.ReactNode;
  paidTo?: string;
  rooms?: { id: string; name: string; balanceCents: number }[];
  onCancel: () => void;
  onSubmit: (
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof: File | undefined,
    paidTo: string,
    roomId: string,
  ) => Promise<void>;
}) {
  const asksPayee = paidTo !== undefined;
  const [roomId, setRoomId] = useState(rooms?.[0]?.id ?? '');
  const [payee, setPayee] = useState(paidTo ?? '');
  const [amount, setAmount] = useState(toDecimal(Math.max(0, defaultAmountCents)));
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('Bank transfer');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const cents = parseAmount(amount);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cents <= 0 || (asksPayee && !payee.trim()) || (rooms && !roomId)) return;
    setBusy(true);
    try {
      await onSubmit(cents, paidOn, method, note, proof ?? undefined, payee.trim(), roomId);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      onSubmit={submit}
      header={
        <div>
          <h2 className="text-base font-semibold text-ink-900">{title}</h2>
          <p className="mt-0.5 text-xs text-ink-500">For {periodLabel}.</p>
        </div>
      }
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="flex-1" disabled={busy || cents <= 0 || (asksPayee && !payee.trim())}>
            {busy ? 'Saving…' : `Record ${formatMoney(cents, symbol)}`}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {notice && <Banner tone="warn">{notice}</Banner>}
        {rooms && (
          <Field label="Who paid">
            <select
              className={inputClass}
              value={roomId}
              onChange={(e) => {
                setRoomId(e.target.value);
                const picked = rooms.find((r) => r.id === e.target.value);
                if (picked) setAmount(toDecimal(Math.max(0, picked.balanceCents)));
              }}
            >
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {asksPayee && (
          <Field label="Paid to">
            <input
              className={inputClass}
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              placeholder="Example Property"
              required
            />
          </Field>
        )}
        <Field label={`Amount (${symbol})`}>
          <input
            className={inputClass}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus={focusOnOpen}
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
        <Field
          label="Screenshot of the transfer (optional)"
          hint={
            proof
              ? proof.name
              : asksPayee
                ? 'A photo or PDF of the transfer. Everyone in the house can see it.'
                : 'A photo or PDF of the payment, so nobody has to take your word for it.'
          }
        >
          <input
            className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-ink-100 file:px-2 file:py-1 file:text-sm file:text-ink-700`}
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => setProof(e.target.files?.[0] ?? null)}
          />
        </Field>
      </div>
    </Sheet>
  );
}
