/** Recording a payment. */

import { useEffect, useRef, useState } from 'react';
import { NEAR_ENOUGH_CENTS } from '../../domain/calc';
import { localDate } from '../../domain/dates';
import {
  differenceFrom,
  fitsWithin,
  matchPayment,
  partsFor,
  type MatchBill,
  type Part,
} from '../../domain/matchPayment';
import { currencySign, formatMoney, type MoneyStyle, parseAmount, toDecimal } from '../../domain/money';
import { extractText, isImage, isPdf } from '../../import/extractText';
import { parsePayment, type ParsedPayment } from '../../import/parsePayment';
import { DocumentIcon, ImageIcon } from './icons';
import { Banner, BillName, Button, Field, formatDate, inputClass } from './primitives';
import Sheet, { focusOnOpen } from './Sheet';

type Filled = 'amount' | 'paidOn' | 'note';

type Scan = { found: ParsedPayment } | { error: string };

export default function PaymentDialog({
  symbol,
  nearEnoughCents = NEAR_ENOUGH_CENTS,
  locale,
  defaultAmountCents,
  periodLabel,
  title = 'Record a payment',
  notice,
  paidTo,
  forSomeoneElse = false,
  collector,
  recorded = [],
  matching,
  onCancel,
  onSubmit,
}: {
  symbol: MoneyStyle;
  nearEnoughCents?: number;
  locale: string;
  defaultAmountCents: number;
  periodLabel: string;
  title?: string;
  notice?: React.ReactNode;
  paidTo?: string;
  forSomeoneElse?: boolean;
  collector?: string | null;
  recorded?: Array<{ amountCents: number; paidOn: string; periodLabel: string; transferCents?: number }>;
  matching?: { pickedId: string; bills: MatchBill[] };
  onCancel: () => void;
  onSubmit: (
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof: File | undefined,
    paidTo: string,
    parts: Part[] | undefined,
  ) => Promise<void>;
}) {
  const asksPayee = paidTo !== undefined;
  const today = localDate();
  const defaults: Record<Filled, string> = {
    amount: toDecimal(Math.max(0, defaultAmountCents)),
    paidOn: today,
    note: '',
  };

  const [stage, setStage] = useState<'screenshot' | 'details'>('screenshot');
  const [payee, setPayee] = useState(paidTo ?? '');
  const [amount, setAmount] = useState(defaults.amount);
  const [paidOn, setPaidOn] = useState(defaults.paidOn);
  const [method, setMethod] = useState('Bank transfer');
  const [note, setNote] = useState(defaults.note);
  const [proof, setProof] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reading, setReading] = useState<{ message: string; ratio: number | null } | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ key: string; choice: string | null }>({ key: '', choice: null });

  const touched = useRef(new Set<Filled>());
  const readNumber = useRef(0);

  useEffect(() => {
    if (!proof || !isImage(proof)) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(proof);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [proof]);

  const setters: Record<Filled, (value: string) => void> = {
    amount: setAmount,
    paidOn: setPaidOn,
    note: setNote,
  };

  const fillFrom = (found: ParsedPayment | null) => {
    const values: Record<Filled, string | undefined> = {
      amount: found?.amountCents ? toDecimal(found.amountCents) : undefined,
      paidOn: found?.paidOn,
      note: found?.reference,
    };
    for (const field of Object.keys(setters) as Filled[]) {
      if (!touched.current.has(field)) setters[field](values[field] ?? defaults[field]);
    }
  };

  const type = (field: Filled, value: string) => {
    touched.current.add(field);
    setters[field](value);
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const mine = ++readNumber.current;
    setProof(file);
    setStage('details');
    setScan(null);
    fillFrom(null);
    if (!isImage(file) && !isPdf(file)) {
      setScan({ error: 'Only a picture or a PDF can be read. Enter the amount and date below.' });
      return;
    }
    setReading({ message: 'Reading the screenshot…', ratio: null });
    try {
      const { text } = await extractText(
        file,
        (message, ratio) => {
          if (mine === readNumber.current) setReading({ message, ratio: ratio ?? null });
        },
        { kind: 'receipt' },
      );
      if (mine !== readNumber.current) return;
      const found = parsePayment(text);
      fillFrom(found);
      setScan({ found });
    } catch {
      if (mine === readNumber.current) {
        setScan({
          error: 'That picture could not be read. Enter the amount and date below. It is still attached.',
        });
      }
    } finally {
      if (mine === readNumber.current) setReading(null);
    }
  };

  const skipReading = () => {
    readNumber.current++;
    setReading(null);
  };

  const removeProof = () => {
    readNumber.current++;
    setProof(null);
    setReading(null);
    setScan(null);
    fillFrom(null);
  };

  const cents = parseAmount(amount);
  const match = matching
    ? matchPayment({ amountCents: cents, pickedId: matching.pickedId, bills: matching.bills, reference: note, paidOn })
    : null;
  const matchKey = JSON.stringify(match);
  const choice = answer.key === matchKey ? answer.choice : null;
  const answerWith = (value: string | null) => setAnswer({ key: matchKey, choice: value });
  const parts = match && matching ? partsFor(match, choice, cents, matching.bills, matching.pickedId) : undefined;
  const billOf = (periodId: string) => matching?.bills.find((bill) => bill.periodId === periodId);
  const ready = cents > 0 && (!asksPayee || payee.trim() !== '') && !reading && parts !== null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      await onSubmit(cents, paidOn, method, note, proof ?? undefined, payee.trim(), parts ?? undefined);
    } finally {
      setBusy(false);
    }
  };

  const ask = asksPayee
    ? {
        title: 'Add the receipt from your bank',
        hint: 'The amount and date are read from it, and the house can see it on the bill.',
      }
    : forSomeoneElse
      ? {
          title: 'Add the screenshot they sent you',
          hint: 'The amount and date are read from it, and it is kept with their payment.',
        }
      : {
          title: 'Add the screenshot from your bank app',
          hint: `The amount and date are read from it, and ${collector ?? 'whoever collects'} sees it beside your payment.`,
        };

  const targetCents = parts
    ? parts.reduce((total, part) => total + (billOf(part.periodId)?.owedCents ?? 0), 0)
    : defaultAmountCents;
  const differs = targetCents > 0 && cents > 0 && cents !== targetCents;
  const whose = forSomeoneElse ? 'their' : 'your';
  const gap = differenceFrom(cents, targetCents);
  const share = !differs || asksPayee
    ? undefined
    : gap.kind === 'over'
      ? gap.cents > fitsWithin(targetCents)
        ? `${formatMoney(gap.cents, symbol)} more than ${whose} share. Paid for something else too?`
        : undefined
      : gap.cents > nearEnoughCents
        ? `${formatMoney(gap.cents, symbol)} short of ${whose} share. The rest stays to pay.`
        : `${formatMoney(gap.cents, symbol)} short, counted as paid.`;
  const offBill =
    differs && asksPayee
      ? `${formatMoney(gap.cents, symbol)} ${gap.kind === 'over' ? 'more' : 'less'} than ${
          parts && parts.length > 1 ? 'these bills' : 'this bill'
        }, which ${parts && parts.length > 1 ? 'come to' : 'is'} ${formatMoney(targetCents, symbol)}.`
      : undefined;

  const twice = !asksPayee
    ? recorded.find((p) => (p.transferCents ?? p.amountCents) === cents && p.paidOn === paidOn)
    : undefined;

  return (
    <Sheet
      onClose={busy ? undefined : onCancel}
      onSubmit={submit}
      header={
        <div>
          <h2 className="text-lg font-semibold leading-snug text-ink-900">{title}</h2>
          <p className="mt-0.5 text-xs text-ink-500">For {periodLabel}.</p>
        </div>
      }
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          {stage === 'details' && (
            <Button type="submit" variant="primary" className="flex-1" disabled={busy || !ready}>
              {busy ? 'Saving…' : reading ? 'Reading…' : `Record ${formatMoney(cents, symbol)}`}
            </Button>
          )}
        </div>
      }
    >
      {stage === 'screenshot' ? (
        <div className="space-y-4">
          {notice && <Banner tone="warn">{notice}</Banner>}
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ink-200 px-6 py-10 text-center transition focus-within:border-ink-900 focus-within:ring-4 focus-within:ring-ink-900/10 hover:border-ink-400 hover:bg-ink-50">
            <span className="mb-1 inline-flex size-14 items-center justify-center rounded-2xl bg-night text-wall">
              <ImageIcon className="size-7" />
            </span>
            <span className="text-balance font-display text-base font-semibold text-ink-900">{ask.title}</span>
            <span className="text-xs text-ink-500">{ask.hint}</span>
            <input
              type="file"
              className="sr-only"
              accept="image/*,application/pdf"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void choose(file);
              }}
            />
          </label>
          <div className="text-center">
            <button
              type="button"
              onClick={() => setStage('details')}
              className="text-sm font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
            >
              No screenshot? Type it in instead
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {proof ? (
            <div className="flex items-center gap-3 rounded-xl border border-ink-200 p-2.5">
              {preview ? (
                <img
                  src={preview}
                  alt="The screenshot being attached"
                  className="h-24 w-auto shrink-0 rounded-lg border border-ink-100 object-contain"
                />
              ) : (
                <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-600">
                  <DocumentIcon className="size-6" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink-800">{proof.name}</p>
                <div className="mt-1 flex gap-3 text-sm">
                  <label className="cursor-pointer font-medium text-ink-600 underline-offset-2 focus-within:underline hover:text-ink-900 hover:underline">
                    Change
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/*,application/pdf"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        void choose(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={removeProof}
                    className="font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-ink-300 px-3 py-2.5 text-sm font-medium text-ink-600 transition focus-within:ring-4 focus-within:ring-ink-900/10 hover:border-ink-400 hover:text-ink-900">
              <ImageIcon className="size-[18px]" />
              Add a screenshot of the payment
              <input
                type="file"
                className="sr-only"
                accept="image/*,application/pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  void choose(file);
                }}
              />
            </label>
          )}

          {reading && (
            <div className="space-y-2 rounded-xl bg-ink-50 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-ink-700">{reading.message}</p>
                <button
                  type="button"
                  onClick={skipReading}
                  className="shrink-0 text-sm font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
                >
                  Skip
                </button>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-200">
                <div
                  className={`h-full rounded-full bg-ink-900 transition-all ${reading.ratio === null ? 'animate-pulse' : ''}`}
                  style={{ width: `${Math.round((reading.ratio ?? 0.3) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {scan && <ScanResult scan={scan} symbol={symbol} locale={locale} />}

          {twice && (
            <Banner tone="warn">
              {forSomeoneElse ? 'They already have' : 'You already recorded'}{' '}
              {formatMoney(twice.amountCents, symbol)} paid on {formatDate(twice.paidOn, locale)},
              for {twice.periodLabel}. Only record it again if it was a second payment.
            </Banner>
          )}

          {notice && <Banner tone="warn">{notice}</Banner>}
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
          <Field label={`Amount (${currencySign(symbol)})`} hint={share}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={amount}
              onChange={(e) => type('amount', e.target.value)}
              autoFocus={focusOnOpen && !proof}
            />
          </Field>
          {match && matching && match.kind !== 'fits' && match.kind !== 'none' && (
            <Suggestion
              match={match}
              choice={choice}
              onChoose={answerWith}
              amount={formatMoney(cents, symbol)}
              picked={billOf(matching.pickedId)}
              billOf={billOf}
              parts={parts}
              symbol={symbol}
              locale={locale}
              collector={asksPayee || forSomeoneElse ? null : collector ?? null}
              whose={asksPayee ? null : whose}
            />
          )}
          {offBill && <Banner tone="warn">{offBill}</Banner>}
          <Field label="Date paid">
            <input
              className={inputClass}
              type="date"
              value={paidOn}
              onChange={(e) => type('paidOn', e.target.value)}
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
              onChange={(e) => type('note', e.target.value)}
              placeholder="Reference used, or anything worth remembering"
            />
          </Field>
        </div>
      )}
    </Sheet>
  );
}

function Suggestion({
  match,
  choice,
  onChoose,
  amount,
  picked,
  billOf,
  parts,
  symbol,
  locale,
  collector,
  whose,
}: {
  match: Exclude<ReturnType<typeof matchPayment>, { kind: 'fits' } | { kind: 'none' }>;
  choice: string | null;
  onChoose: (choice: string | null) => void;
  amount: string;
  picked: MatchBill | undefined;
  billOf: (periodId: string) => MatchBill | undefined;
  parts: Part[] | null | undefined;
  symbol: MoneyStyle;
  locale: string;
  collector: string | null;
  whose: string | null;
}) {
  const name = (bill: MatchBill | undefined) =>
    bill ? <BillName label={bill.label} locale={locale} /> : 'that bill';
  const options: Array<{ value: string | null; label: React.ReactNode }> = [];
  let question: React.ReactNode;

  if (match.kind === 'other') {
    const other = billOf(match.periodId);
    question = (
      <>
        This is {amount}, {whose ? `${whose} ` : 'the '}
        {name(other)} {whose ? 'share' : 'bill'}. Record it for {name(other)}?
      </>
    );
    options.push({ value: null, label: <>Record it for {name(other)}</> });
    options.push({ value: 'picked', label: <>Keep it on {name(picked)}</> });
  } else if (match.kind === 'several') {
    const bills = match.periodIds.map(billOf);
    question = (
      <>
        {amount} is {whose ? `${whose} ` : 'the '}
        {bills.map((bill, index) => (
          <span key={index}>
            {index > 0 && (index === bills.length - 1 ? ' and ' : ', ')}
            {name(bill)}
          </span>
        ))}{' '}
        together.
      </>
    );
    options.push({
      value: null,
      label: (
        <span className="block">
          Record it for {bills.length === 2 ? 'both' : 'all of them'}
          {choice === null && parts && (
            <span className="mt-1 block space-y-0.5 text-xs font-normal text-ink-500">
              {parts.map((part) => (
                <span key={part.periodId} className="flex justify-between gap-3">
                  {name(billOf(part.periodId))}
                  <span className="tabular">{formatMoney(part.amountCents, symbol)}</span>
                </span>
              ))}
            </span>
          )}
        </span>
      ),
    });
    options.push({ value: 'picked', label: <>Just {name(picked)}</> });
  } else {
    question = 'Which bill is this for?';
    for (const periodId of match.periodIds) options.push({ value: periodId, label: name(billOf(periodId)) });
  }

  return (
    <div className="space-y-2 rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-inset ring-amber-600/20">
      <p className="text-sm text-ink-800">{question}</p>
      <div role="radiogroup" aria-label="Which bill" className="space-y-1.5">
        {options.map((option) => {
          const on = choice === option.value;
          return (
            <label
              key={option.value ?? 'suggested'}
              className="flex cursor-pointer items-start gap-2.5 rounded-lg bg-white px-3 py-2 text-sm font-medium text-ink-900 ring-1 ring-inset ring-ink-200"
            >
              <input
                type="radio"
                className="mt-0.5 size-4 shrink-0 accent-ink-900"
                checked={on}
                onChange={() => onChoose(option.value)}
              />
              <span className="min-w-0 flex-1">{option.label}</span>
            </label>
          );
        })}
      </div>
      {match.kind === 'several' && collector && (
        <p className="text-xs text-ink-600">Next time, one payment per bill makes it easier for {collector}.</p>
      )}
    </div>
  );
}

function ScanResult({ scan, symbol, locale }: { scan: Scan; symbol: MoneyStyle; locale: string }) {
  if ('error' in scan) return <Banner tone="warn">{scan.error}</Banner>;
  const { amountCents, paidOn } = scan.found;
  const amount = amountCents ? formatMoney(amountCents, symbol) : null;
  const date = paidOn ? formatDate(paidOn, locale) : null;
  if (amount && date) {
    return (
      <Banner tone="success">
        Read from the screenshot: <strong>{amount}</strong>, paid {date}. Check they match it.
      </Banner>
    );
  }
  if (amount || date) {
    return (
      <Banner tone="info">
        Read {amount ? <strong>{amount}</strong> : `the date, ${date},`} from the screenshot. Fill
        in the {amount ? 'date' : 'amount'} below.
      </Banner>
    );
  }
  return (
    <Banner tone="warn">
      No amount or date could be read from that picture. Enter them below. It is still attached.
    </Banner>
  );
}
