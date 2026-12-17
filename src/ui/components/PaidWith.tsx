/** Under a payment that was one transfer for several bills. */

import { Fragment } from 'react';
import { formatMoney, type MoneyStyle } from '../../domain/money';
import type { BillPeriod, Payment } from '../../domain/types';
import { LinkIcon } from './icons';
import { BillName } from './primitives';

export default function PaidWith({
  others,
  totalCents,
  periods,
  symbol,
  locale,
  onOpenBill,
  canOpen = () => true,
}: {
  others: Payment[];
  totalCents: number;
  periods: BillPeriod[];
  symbol: MoneyStyle;
  locale: string;
  onOpenBill?: (periodId: string) => void;
  canOpen?: (periodId: string) => boolean;
}) {
  return (
    <p className="flex items-start gap-1.5 text-xs text-ink-500">
      <LinkIcon className="mt-px size-3.5 shrink-0" />
      <span>
        Paid with{' '}
        {others.map((payment, index) => {
          const label = periods.find((p) => p.id === payment.periodId)?.label ?? 'another bill';
          return (
            <Fragment key={payment.id}>
              {index > 0 && (index === others.length - 1 ? ' and ' : ', ')}
              {onOpenBill && canOpen(payment.periodId) ? (
                <button
                  type="button"
                  onClick={() => onOpenBill(payment.periodId)}
                  className="font-medium text-ink-700 underline decoration-ink-300 underline-offset-2 hover:text-ink-900"
                >
                  <BillName label={label} locale={locale} />
                </button>
              ) : (
                <span className="font-medium text-ink-700">
                  <BillName label={label} locale={locale} />
                </span>
              )}
            </Fragment>
          );
        })}{' '}
        · <span className="tabular">{formatMoney(totalCents, symbol)}</span> in all
      </span>
    </p>
  );
}
