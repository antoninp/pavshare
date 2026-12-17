/** The whole split of one bill. */

import type { PeriodResult } from '../../domain/calc';
import { formatMoney, type MoneyStyle } from '../../domain/money';
import { houseName } from '../../domain/houses';
import type { BillPeriod, House } from '../../domain/types';

const STICKY = 'sticky left-0 z-[1]';

export default function SplitTable({
  period,
  result,
  symbol,
  houses,
  highlightRoomId,
}: {
  period: BillPeriod;
  result: PeriodResult;
  symbol: MoneyStyle;
  houses: House[];
  highlightRoomId?: string;
}) {
  const totalPeople = result.statements.reduce((a, s) => a + s.occupancy.persons, 0);
  const anyPartial = result.statements.some((s) => s.occupancy.occupiedDays !== period.daysInPeriod);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink-100 text-left text-xs text-ink-500">
            <th className={`${STICKY} bg-white py-2 pl-4 pr-3 font-medium sm:pl-5`}>Room</th>
            <th className="px-3 text-right font-medium">People</th>
            {anyPartial && (
              <th className="whitespace-nowrap px-3 text-right font-medium">Days of {period.daysInPeriod}</th>
            )}
            {period.charges.map((charge) => (
              <th key={charge.id} className="px-3 text-right font-medium">
                <span className="block max-w-[7rem] truncate" title={charge.label}>
                  {charge.label || 'Charge'}
                </span>
              </th>
            ))}
            <th className="py-2 pl-3 pr-4 text-right font-medium text-ink-600 sm:pr-5">Owes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {result.statements.map((statement) => {
            const mine = statement.roomId === highlightRoomId;
            const partial = statement.occupancy.occupiedDays !== period.daysInPeriod;
            return (
              <tr key={statement.roomId} className={mine ? 'bg-ink-50' : undefined}>
                <td
                  className={`${STICKY} whitespace-nowrap py-2.5 pl-4 pr-3 sm:pl-5 ${mine ? 'bg-ink-50' : 'bg-white'}`}
                >
                  <span className="font-medium text-ink-800">{statement.roomName}</span>
                  {houses.length > 1 && (
                    <span className="ml-1.5 text-xs text-ink-400">{houseName(houses, statement.houseId)}</span>
                  )}
                  {mine && (
                    <span className="ml-1.5 rounded bg-ink-900 px-1 py-px text-[10px] font-medium text-white">
                      you
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 text-right tabular text-ink-700">
                  {statement.occupancy.persons}
                </td>
                {anyPartial && (
                  <td
                    className={`whitespace-nowrap px-3 text-right tabular ${
                      partial ? 'font-semibold text-ink-900' : 'text-ink-400'
                    }`}
                  >
                    {statement.occupancy.occupiedDays}
                  </td>
                )}
                {period.charges.map((charge) => {
                  const line = statement.lines.find((l) => l.chargeId === charge.id);
                  return (
                    <td key={charge.id} className="px-3 text-right tabular text-ink-600">
                      {line ? (
                        formatMoney(line.shareCents, symbol)
                      ) : (
                        <span className="text-ink-300">-</span>
                      )}
                    </td>
                  );
                })}
                <td className="py-2.5 pl-3 pr-4 text-right font-semibold tabular text-ink-900 sm:pr-5">
                  {formatMoney(statement.totalDueCents, symbol)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink-200 text-ink-900">
            <td className={`${STICKY} bg-white py-2.5 pl-4 pr-3 font-semibold sm:pl-5`}>Total</td>
            <td className="px-3 text-right font-medium tabular">{totalPeople}</td>
            {anyPartial && <td />}
            {period.charges.map((charge) => {
              const chargeResult = result.charges.find((c) => c.charge.id === charge.id);
              return (
                <td key={charge.id} className="px-3 text-right font-medium tabular">
                  {formatMoney(chargeResult?.collectibleCents ?? 0, symbol)}
                </td>
              );
            })}
            <td className="py-2.5 pl-3 pr-4 text-right font-semibold tabular sm:pr-5">
              {formatMoney(result.collectibleCents, symbol)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
