/** Editing one charge. */

import { useState } from 'react';
import { chargeDaysFor, daysBetween } from '../../domain/calc';
import { formatMoney, parseAmount, toDecimal } from '../../domain/money';
import type { BillPeriod, Charge, SplitBasis } from '../../domain/types';
import type { Household } from '../useHousehold';
import { Badge, Banner, Button, Field, inputClass } from './primitives';

const BASIS_LABELS: Record<SplitBasis, { label: string; hint: string }> = {
  perPerson: { label: 'Per person', hint: 'Weighted by how many people live in each room.' },
  perRoom: { label: 'Per room', hint: 'Every room in scope pays the same.' },
  custom: { label: 'Custom', hint: 'You set the weights yourself.' },
};

export default function ChargeEditor({
  household,
  period,
  charge: initial,
  onSave,
  onDelete,
  onCancel,
}: {
  household: Household;
  period: BillPeriod;
  charge: Charge;
  onSave: (charge: Charge) => Promise<void>;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const { data } = household;
  const symbol = data.settings.currencySymbol;
  const [charge, setCharge] = useState<Charge>(initial);
  const [amount, setAmount] = useState(toDecimal(initial.amountCents));
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(initial.coversFrom || Object.keys(initial.prepaidDays ?? {}).length > 0),
  );
  const [busy, setBusy] = useState(false);

  const patch = (next: Partial<Charge>) => setCharge((c) => ({ ...c, ...next }));

  const eligibleRooms = data.rooms.filter((r) => charge.houseIds.includes(r.houseId));
  const chargeDays = chargeDaysFor(charge, period);

  const toggleHouse = (houseId: string) => {
    const has = charge.houseIds.includes(houseId);
    patch({
      houseIds: has
        ? charge.houseIds.filter((h) => h !== houseId)
        : [...charge.houseIds, houseId],
    });
  };

  const setPrepaid = (roomId: string, days: number) => {
    const next = { ...(charge.prepaidDays ?? {}) };
    if (days > 0) next[roomId] = days;
    else delete next[roomId];
    patch({ prepaidDays: Object.keys(next).length ? next : undefined });
  };

  const setWeight = (roomId: string, weight: number) => {
    const next = { ...(charge.customWeights ?? {}) };
    if (weight > 0) next[roomId] = weight;
    else delete next[roomId];
    patch({ customWeights: next });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await onSave({ ...charge, amountCents: parseAmount(amount) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center overflow-y-auto bg-ink-900/40 sm:items-start sm:p-4">
      <form
        onSubmit={submit}
        className="my-0 w-full max-w-2xl rounded-t-2xl bg-white shadow-xl sm:my-6 sm:rounded-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 rounded-t-2xl border-b border-ink-100 bg-white px-5 py-3.5">
          <h2 className="text-base font-semibold text-ink-900">
            {onDelete ? 'Edit charge' : 'Add charge'}
          </h2>
          <div className="flex gap-2">
            <Button onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy || !charge.label.trim()}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </header>

        <div
          className="space-y-5 px-5 py-5"
          style={{ paddingBottom: 'calc(var(--sab) + 1.25rem)' }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="What is it">
              <input
                className={inputClass}
                value={charge.label}
                onChange={(e) => patch({ label: e.target.value })}
                placeholder="Electricity, Water, Broadband…"
                autoFocus
                required
              />
            </Field>
            <Field label={`Amount (${symbol})`}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="Which bill it came from">
              <input
                className={inputClass}
                value={charge.source}
                onChange={(e) => patch({ source: e.target.value })}
                placeholder="Power Ltd, Example Property Services…"
              />
            </Field>
            <Field label="Invoice number" hint="Optional, but it makes checking back easy.">
              <input
                className={inputClass}
                value={charge.reference ?? ''}
                onChange={(e) => patch({ reference: e.target.value || undefined })}
              />
            </Field>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-600">Who shares it</span>
            <div className="flex flex-wrap gap-2">
              {data.houses.map((house) => {
                const on = charge.houseIds.includes(house.id);
                return (
                  <button
                    key={house.id}
                    type="button"
                    onClick={() => toggleHouse(house.id)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      on
                        ? 'border-ink-900 bg-ink-900 text-white'
                        : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50'
                    }`}
                  >
                    House {house.name}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-ink-400">
              {charge.houseIds.length === 0
                ? 'Nobody is paying this — pick at least one house.'
                : `Split between ${eligibleRooms.length} ${eligibleRooms.length === 1 ? 'room' : 'rooms'}.`}
            </p>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-600">How it divides</span>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(BASIS_LABELS) as SplitBasis[]).map((basis) => (
                <button
                  key={basis}
                  type="button"
                  onClick={() => patch({ basis })}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    charge.basis === basis
                      ? 'border-ink-900 bg-ink-900 text-white'
                      : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50'
                  }`}
                >
                  {BASIS_LABELS[basis].label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-ink-400">{BASIS_LABELS[charge.basis].hint}</p>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl bg-ink-50 px-4 py-3">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-ink-900"
              checked={charge.collect}
              onChange={(e) => patch({ collect: e.target.checked })}
            />
            <span className="text-sm">
              <span className="font-medium text-ink-900">The admin collects this money</span>
              <span className="block text-xs text-ink-500">
                Untick for a bill the house pays direct to the supplier — B's own power bill,
                say. It still shows on their statement but is not chased.
              </span>
            </span>
          </label>

          {charge.basis === 'custom' && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-ink-600">Custom weights</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {eligibleRooms.map((room) => (
                  <div key={room.id} className="flex items-center gap-2">
                    <span className="flex-1 truncate text-sm text-ink-700">{room.name}</span>
                    <input
                      className={`${inputClass} w-24`}
                      type="number"
                      min={0}
                      step="any"
                      value={charge.customWeights?.[room.id] ?? 0}
                      onChange={(e) => setWeight(room.id, Number(e.target.value))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-ink-100 pt-4">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-medium text-ink-500 hover:text-ink-800"
            >
              {showAdvanced ? '− Hide' : '+ Show'} billing window and prepaid days
            </button>

            {showAdvanced && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="This charge covers, from">
                    <input
                      className={inputClass}
                      type="date"
                      value={charge.coversFrom ?? ''}
                      onChange={(e) => {
                        const coversFrom = e.target.value || undefined;
                        patch({
                          coversFrom,
                          daysCovered:
                            coversFrom && charge.coversTo
                              ? daysBetween(coversFrom, charge.coversTo)
                              : undefined,
                        });
                      }}
                    />
                  </Field>
                  <Field
                    label="to"
                    hint={
                      charge.coversFrom && charge.coversTo
                        ? `${chargeDays} days`
                        : `Defaults to the period: ${period.daysInPeriod} days.`
                    }
                  >
                    <input
                      className={inputClass}
                      type="date"
                      value={charge.coversTo ?? ''}
                      onChange={(e) => {
                        const coversTo = e.target.value || undefined;
                        patch({
                          coversTo,
                          daysCovered:
                            charge.coversFrom && coversTo
                              ? daysBetween(charge.coversFrom, coversTo)
                              : undefined,
                        });
                      }}
                    />
                  </Field>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-ink-600">
                    Days already paid in advance
                  </span>
                  <Banner tone="info">
                    A room that has already paid for part of this charge is credited for those
                    days. The credit comes off the total to collect — it is not passed on to
                    anyone else.
                  </Banner>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {eligibleRooms.map((room) => (
                      <div key={room.id} className="flex items-center gap-2">
                        <span className="flex-1 truncate text-sm text-ink-700">{room.name}</span>
                        <input
                          className={`${inputClass} w-24`}
                          type="number"
                          min={0}
                          max={chargeDays}
                          value={charge.prepaidDays?.[room.id] ?? 0}
                          onChange={(e) => setPrepaid(room.id, Number(e.target.value))}
                        />
                        <span className="w-14 shrink-0 text-xs text-ink-400">of {chargeDays}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-ink-100 pt-4">
            <span className="text-sm text-ink-500">
              {formatMoney(parseAmount(amount), symbol)}
              {charge.houseIds.length > 1 ? (
                <Badge tone="blue">
                  <span className="ml-1">shared</span>
                </Badge>
              ) : null}
            </span>
            {onDelete && (
              <Button variant="danger" onClick={onDelete} disabled={busy}>
                Delete charge
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
