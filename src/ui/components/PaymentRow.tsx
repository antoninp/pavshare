/** One payment, laid out the same wherever it is listed. */

import type { ReactNode } from 'react';
import { formatMoney, type MoneyStyle } from '../../domain/money';
import type { Payment } from '../../domain/types';
import { formatDate } from './primitives';

export default function PaymentRow({
  payment,
  symbol,
  locale,
  proof,
  compact = false,
  under,
  children,
  onOpenProof,
}: {
  payment: Payment;
  symbol: MoneyStyle;
  locale: string;
  proof?: ReactNode;
  compact?: boolean;
  under?: ReactNode;
  children?: ReactNode;
  onOpenProof?: () => void;
}) {
  const facts = (
    <>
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
    </>
  );
  const line = 'flex items-start justify-between gap-3';
  return (
    <div>
      {onOpenProof ? (
        <button type="button" onClick={onOpenProof} className={`${line} group w-full text-left`}>
          {facts}
          <span className="sr-only">See the proof</span>
        </button>
      ) : (
        <div className={line}>{facts}</div>
      )}
      {under && <div className="mt-1.5">{under}</div>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
