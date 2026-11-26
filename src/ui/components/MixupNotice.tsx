/** A payment that looks like it went on the wrong bill, said in a line, with the one tap that puts it right. */

import { useState } from 'react';
import { applyMixup, type Mixup } from '../../domain/mixups';
import { formatMoney } from '../../domain/money';
import type { Attachment, BillPeriod, Payment } from '../../domain/types';
import { newId } from '../../storage';
import type { Backend } from '../../storage/backend';
import { billFileName } from '../../storage/fileChunks';
import { Banner, BillName, Button } from './primitives';

export default function MixupNotice({
  mixup,
  periods,
  whose,
  symbol,
  locale,
  canFix,
  onFix,
}: {
  mixup: Mixup;
  periods: BillPeriod[];
  whose: 'your' | 'their';
  symbol: string;
  locale: string;
  canFix: boolean;
  onFix: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const name = (periodId: string) => (
    <BillName label={periods.find((p) => p.id === periodId)?.label ?? 'another bill'} locale={locale} />
  );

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
          <Button
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onFix().finally(() => setBusy(false));
            }}
          >
            {busy ? 'Saving…' : action}
          </Button>
        </span>
      )}
    </Banner>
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
