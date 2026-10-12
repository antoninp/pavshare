/** Admin: the list of billing periods, and the editor for one of them. */

import { useMemo, useState } from 'react';
import { daysBetween } from '../../domain/calc';
import { formatMoney } from '../../domain/money';
import { HOUSE_A } from '../../domain/seed';
import type { BillPeriod } from '../../domain/types';
import { newId } from '../../storage';
import { closeInTab, openInTab, useRoute } from '../history';
import type { Household } from '../useHousehold';
import ImportDialog from './ImportDialog';
import PeriodEditor from './PeriodEditor';
import { ChevronRightIcon, PlusIcon } from './icons';
import { Badge, BillName, Button, Card, Empty, formatDateRange, Segmented } from './primitives';
import { BillMark } from './utilityColors';

export default function PeriodsView({ household }: { household: Household }) {
  const { data, resultsById, backend, auth, collectorOf, lookOf } = household;
  const [house, setHouse] = useState<string>('all');
  const houses = data.houses.filter((h) =>
    household.periods.some((p) => p.charges.some((c) => c.houseIds.includes(h.id))),
  );
  const periods = useMemo(
    () =>
      house === 'all'
        ? household.periods
        : household.periods.filter((p) => p.charges.some((c) => c.houseIds.includes(house))),
    [household.periods, house],
  );
  const route = useRoute();
  const editing = route.tab === 'bills' ? route.id : null;
  const setEditing = (id: string | null) =>
    id ? openInTab({ tab: 'bills', id }) : closeInTab({ tab: 'bills', id: null });
  const [adding, setAdding] = useState(false);
  const symbol = data.settings.currencySymbol;

  const editingPeriod = useMemo(
    () => periods.find((p) => p.id === editing) ?? null,
    [periods, editing],
  );

  const createPeriod = async () => {
    if (!backend) return;
    const today = new Date();
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    const start = new Date(end.getFullYear(), end.getMonth(), 1);
    const startISO = start.toISOString().slice(0, 10);
    const endISO = end.toISOString().slice(0, 10);

    const period: BillPeriod = {
      id: newId('period'),
      label: end.toLocaleDateString(data.settings.locale, { month: 'long', year: 'numeric' }),
      startDate: startISO,
      endDate: endISO,
      daysInPeriod: daysBetween(startISO, endISO),
      status: 'draft',
      charges: [],
      occupancy: {},
      collectorUid: auth.user?.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await backend.savePeriod(period);
    setEditing(period.id);
  };

  if (editingPeriod) {
    return (
      <PeriodEditor
        household={household}
        period={editingPeriod}
        onClose={() => setEditing(null)}
      />
    );
  }

  return (
    <Card
      title="Bills"
      actions={
        <>
          <Button variant="primary" onClick={() => setAdding(true)}>
            <PlusIcon className="size-[18px]" />
            Add a bill
          </Button>
        </>
      }
    >
      {houses.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-2.5 sm:px-5">
          <span className="text-xs font-medium text-ink-500">For</span>
          <Segmented
            label="Which house"
            options={[
              { value: 'all', label: 'All' },
              ...houses.map((h) => ({ value: h.id, label: `House ${h.name}` })),
            ]}
            value={house}
            onChange={setHouse}
          />
        </div>
      )}
      {periods.length === 0 ? (
        <Empty>No bills yet. Add one and its name and dates come from the invoice.</Empty>
      ) : (
        <ul className="divide-y divide-ink-100">
          {periods.map((period) => {
            const result = resultsById.get(period.id);
            const houses = new Set(period.charges.flatMap((c) => c.houseIds));
            return (
              <li key={period.id}>
                <button
                  type="button"
                  onClick={() => setEditing(period.id)}
                  className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-1 px-4 py-3.5 text-left transition [grid-template-areas:'tile_name_total_go'_'._status_status_go'_'._meta_meta_go'] hover:bg-ink-50 sm:grid-cols-[auto_minmax(0,max-content)_minmax(0,1fr)_auto_auto] sm:gap-x-3 sm:px-5 sm:[grid-template-areas:'tile_name_badges_total_go'_'._meta_meta_due_go']"
                >
                  <BillMark look={lookOf(period)} size="sm" className="self-start [grid-area:tile] mt-0.5" />
                  <span className="min-w-0 font-semibold text-ink-900 [grid-area:name]">
                    <BillName label={period.label} locale={data.settings.locale} />
                  </span>
                  <div className="whitespace-nowrap text-right font-semibold tabular text-ink-900 [grid-area:total]">
                    {formatMoney(result?.billedCents ?? 0, symbol)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 [grid-area:status] sm:contents">
                    <span className="flex flex-wrap items-center gap-1.5 sm:[grid-area:badges]">
                      <StatusBadge status={period.status} />
                      {period.settlement && <Badge tone="green">landlord paid</Badge>}
                    </span>
                    {result && result.collectibleCents > 0 && (
                      <div className="ml-auto whitespace-nowrap text-right text-xs leading-5 text-ink-500 sm:ml-0 sm:[grid-area:due]">
                        {result.outstandingCents > 0 ? (
                          <>
                            <span className="tabular">{formatMoney(result.outstandingCents, symbol)}</span> to collect
                          </>
                        ) : (
                          <span className="font-medium text-emerald-700">all collected</span>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-xs leading-snug text-ink-500 [contain:inline-size] [grid-area:meta]">
                    {formatDateRange(period.startDate, period.endDate, data.settings.locale)}
                    {period.charges.length === 0 && ', no charges yet'}
                    {houses.size > 1 ? (
                      <>
                        , <span className="whitespace-nowrap">A &amp; B</span>
                      </>
                    ) : houses.has(HOUSE_A) ? (
                      ', A only'
                    ) : (
                      ''
                    )}
                    {period.collectorUid && period.collectorUid !== auth.user?.uid && collectorOf(period).name
                      ? `, ${collectorOf(period).name} collects`
                      : ''}
                  </p>
                  <ChevronRightIcon className="size-[18px] text-ink-300 transition [grid-area:go] group-hover:text-ink-500" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {adding && (
        <ImportDialog
          household={household}
          period={null}
          onCancel={() => setAdding(false)}
          onEnterByHand={() => {
            setAdding(false);
            void createPeriod();
          }}
          onDone={(id) => {
            setAdding(false);
            setEditing(id);
          }}
        />
      )}
    </Card>
  );
}

export function StatusBadge({ status }: { status: BillPeriod['status'] }) {
  if (status === 'draft') return <Badge tone="amber">draft</Badge>;
  if (status === 'published') return <Badge tone="night">published</Badge>;
  return <Badge tone="green">closed</Badge>;
}
