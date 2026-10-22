/** One payment, laid out the same wherever it is listed. */

import type { ReactNode } from 'react';
import { formatMoney } from '../../domain/money';
import type { Payment } from '../../domain/types';
import { formatDate } from './primitives';

export default function PaymentRow({
  payment,
  symbol,
  locale,
  proof,
  compact = false,
  children,
}: {
  payment: Payment;
  symbol: string;
  locale: string;
  proof?: ReactNode;
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-0.5">
          <p
            className={`font-display font-semibold leading-tight tabular text-ink-900 ${compact ? 'text-[15px]' : 'text-lg'}`}
          >
            {formatMoney(payment.amountCents, symbol)}
          </p>
          <p className="mt-1 text-xs text-ink-500">
            {formatDate(payment.paidOn, locale)}
            {payment.method && `, ${payment.method}`}
          </p>
          {payment.note && <p className="mt-0.5 text-xs text-ink-500">{payment.note}</p>}
        </div>
        {proof}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
