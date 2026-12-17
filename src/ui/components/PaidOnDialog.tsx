/** Recording that a bill went on to the landlord, with the screenshot of the transfer. */

import { landlordOf } from '../../domain/collector';
import { landlordBillsToMatch, type Part } from '../../domain/matchPayment';
import type { BillPeriod } from '../../domain/types';
import { billFileName } from '../../storage/fileChunks';
import type { Household } from '../useHousehold';
import PaymentDialog from './PaymentDialog';
import { moneyStyle } from '../../domain/money';

export default function PaidOnDialog({
  household,
  period,
  onClose,
}: {
  household: Household;
  period: BillPeriod;
  onClose: () => void;
}) {
  const { data, periods, resultsById, backend, auth } = household;
  const collectibleOf = (p: BillPeriod) => resultsById.get(p.id)?.collectibleCents ?? 0;

  const record = async (
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof: File | undefined,
    paidTo: string,
    parts: Part[] | undefined,
  ) => {
    if (!backend) return;
    const taken = data.attachments.map((a) => a.name);
    for (const part of parts ?? [{ periodId: period.id, amountCents }]) {
      const bill = periods.find((p) => p.id === part.periodId);
      if (!bill) continue;
      if (proof) {
        const named = new File([proof], billFileName(`${bill.label} paid to ${paidTo}`, proof.name, taken), {
          type: proof.type,
        });
        taken.push(named.name);
        await backend.addAttachment(bill.id, named, { receipt: true });
      }
      const now = new Date().toISOString();
      await backend.savePeriod({
        ...bill,
        settlement: {
          paidTo,
          amountCents: part.amountCents,
          paidOn,
          method: method || undefined,
          note: note || undefined,
          recordedBy: auth.user?.uid ?? 'unknown',
          recordedAt: now,
        },
        updatedAt: now,
      });
    }
    onClose();
  };

  return (
    <PaymentDialog
      symbol={moneyStyle(data.settings)}
      nearEnoughCents={data.settings.nearEnoughCents}
      locale={data.settings.locale}
      title="Record paying the bill"
      periodLabel={period.label}
      paidTo={landlordOf(data.settings, periods)}
      defaultAmountCents={collectibleOf(period)}
      matching={{ pickedId: period.id, bills: landlordBillsToMatch(period, periods, collectibleOf) }}
      onCancel={onClose}
      onSubmit={record}
    />
  );
}
