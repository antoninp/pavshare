/** A payment that looks like it went on the wrong bill, said in a line, with what puts it right. */

import { useState } from 'react';
import { applyMixup, previewMixup, type Mixup } from '../../domain/mixups';
import { formatMoney, type MoneyStyle } from '../../domain/money';
import type { Attachment, BillPeriod, Payment } from '../../domain/types';
import { newId } from '../../storage';
import type { Backend } from '../../storage/backend';
import { billFileName } from '../../storage/fileChunks';
import { Banner, BillName, Button } from './primitives';
import Sheet from './Sheet';

export default function MixupNotice({
  mixup,
  periods,
  whose,
  symbol,
  locale,
  canFix,
  onPreview,
}: {
  mixup: Mixup;
  periods: BillPeriod[];
  whose: 'your' | 'their';
  symbol: MoneyStyle;
  locale: string;
  canFix: boolean;
  onPreview: () => void;
}) {
  const name = (periodId: string) => <BillName label={labelOf(periods, periodId)} locale={locale} />;

  let line: React.ReactNode;
  let action: string;
  if (mixup.kind === 'swap') {
    line = (
      <>
        Looks like {whose} {name(mixup.periodIds[0])} and {name(mixup.periodIds[1])} payments went on the
        wrong bills.
      </>
    );
    action = 'Swap them';
  } else if (mixup.kind === 'move') {
    line = (
      <>
        Looks like {whose} {formatMoney(mixup.payment.amountCents, symbol)} on {name(mixup.periodIds[0])} was
        for {name(mixup.toPeriodId)}.
      </>
    );
    action = 'Move it';
  } else {
    const others = mixup.parts.filter((part) => part.periodId !== mixup.payment.periodId);
    line = (
      <>
        Looks like {whose} {formatMoney(mixup.payment.amountCents, symbol)} on {name(mixup.payment.periodId)}{' '}
        paid{' '}
        {others.map((part, index) => (
          <span key={part.periodId}>
            {index > 0 && ' and '}
            {name(part.periodId)}
          </span>
        ))}{' '}
        too.
      </>
    );
    action = 'Split it';
  }

  return (
    <Banner tone="warn">
      <span className="block">{line}</span>
      {canFix && (
        <span className="mt-2 block">
          <Button onClick={onPreview}>{action}</Button>
        </span>
      )}
    </Banner>
  );
}

function labelOf(periods: BillPeriod[], periodId: string): string {
  return periods.find((p) => p.id === periodId)?.label ?? 'another bill';
}

export function MixupPreview({
  mixup,
  periods,
  whose,
  roomName,
  hasScreenshot,
  symbol,
  locale,
  onFix,
  onClose,
}: {
  mixup: Mixup;
  periods: BillPeriod[];
  whose: 'your' | 'their';
  roomName: string;
  hasScreenshot: boolean;
  symbol: MoneyStyle;
  locale: string;
  onFix: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const name = (periodId: string) => <BillName label={labelOf(periods, periodId)} locale={locale} />;
  const owner = whose === 'your' ? 'your' : `${roomName}'s`;
  const amount = mixup.kind === 'swap' ? '' : ` ${formatMoney(mixup.payment.amountCents, symbol)}`;
  const [title, verb] =
    mixup.kind === 'swap'
      ? [`Swap ${owner} payments`, 'Swap']
      : mixup.kind === 'move'
        ? [`Move ${owner}${amount}`, 'Move']
        : [`Split ${owner}${amount}`, 'Split'];
  const rows = previewMixup(mixup);

  const fix = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onFix();
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      onClose={busy ? undefined : onClose}
      header={<h2 className="text-lg font-semibold leading-snug text-ink-900">{title}</h2>}
      footer={
        <div className="flex gap-2">
          <Button className="ml-auto" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void fix()} disabled={busy}>
            {busy ? 'Saving…' : verb}
          </Button>
        </div>
      }
    >
      <ul className="divide-y divide-ink-100 rounded-xl bg-ink-50 px-3.5">
        {rows.map((row) => (
          <li key={`${row.periodId}-${row.fromPeriodId ?? ''}`} className="flex items-start justify-between gap-3 py-2.5">
            <span className="min-w-0 text-sm text-ink-900">
              {name(row.periodId)}
              {row.fromPeriodId && <span className="mt-0.5 block text-xs text-ink-500">from {name(row.fromPeriodId)}</span>}
            </span>
            <span className="shrink-0 text-sm font-semibold tabular text-ink-900">{formatMoney(row.amountCents, symbol)}</span>
          </li>
        ))}
      </ul>
      {mixup.kind === 'split' && hasScreenshot && (
        <p className="mt-3 text-sm text-ink-600">
          The screenshot stays on {rows.length === 2 ? 'both' : rows.length === 3 ? 'all three' : 'each of them'}.
        </p>
      )}
      {failed && (
        <div className="mt-3">
          <Banner tone="error">That did not save. Check the connection and try again.</Banner>
        </div>
      )}
    </Sheet>
  );
}

export async function fixMixup(
  backend: Backend,
  mixup: Mixup,
  attachments: Attachment[],
  periods: BillPeriod[],
  roomName: string,
): Promise<void> {
  const saved = applyMixup(mixup, () => newId('pay'));
  for (const payment of saved) await backend.savePayment(payment);
  if (mixup.kind !== 'split') return;
  const proof = attachments.find((a) => a.paymentId === mixup.payment.id);
  if (!proof) return;
  const blob = await backend.readAttachment(proof.id);
  const taken = attachments.map((a) => a.name);
  const added = saved.filter((payment: Payment) => payment.id !== mixup.payment.id);
  for (const payment of added) {
    const label = periods.find((p) => p.id === payment.periodId)?.label ?? 'payment';
    const file = new File([blob], billFileName(`${roomName} paid ${label}`, proof.name, taken), {
      type: proof.contentType,
    });
    taken.push(file.name);
    await backend.addAttachment(payment.periodId, file, { paymentId: payment.id });
  }
}
