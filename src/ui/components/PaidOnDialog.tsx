/** Recording that a bill went on to the landlord, with the screenshot of the transfer. */

import { landlordOf } from '../../domain/collector';
import type { BillPeriod } from '../../domain/types';
import { billFileName } from '../../storage/fileChunks';
import type { Household } from '../useHousehold';
import PaymentDialog from './PaymentDialog';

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
  const result = resultsById.get(period.id);

  const record = async (
    amountCents: number,
    paidOn: string,
    method: string,
    note: string,
    proof: File | undefined,
    paidTo: string,
  ) => {
    if (!backend) return;
    if (proof) {
      const taken = data.attachments.map((a) => a.name);
      const named = new File([proof], billFileName(`${period.label} paid to ${paidTo}`, proof.name, taken), {
        type: proof.type,
      });
      await backend.addAttachment(period.id, named, { receipt: true });
    }
    const now = new Date().toISOString();
    await backend.savePeriod({
      ...period,
      settlement: {
        paidTo,
        amountCents,
        paidOn,
        method: method || undefined,
        note: note || undefined,
        recordedBy: auth.user?.uid ?? 'unknown',
        recordedAt: now,
      },
      updatedAt: now,
    });
    onClose();
  };

  return (
    <PaymentDialog
      symbol={data.settings.currencySymbol}
      locale={data.settings.locale}
      title="Record paying the bill"
      periodLabel={period.label}
      paidTo={landlordOf(data.settings, periods)}
      defaultAmountCents={result?.collectibleCents ?? 0}
      onCancel={onClose}
      onSubmit={record}
    />
  );
}
