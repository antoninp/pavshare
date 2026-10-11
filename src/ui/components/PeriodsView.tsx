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
import { Badge, Button, Card, Empty, formatDateRange, Segmented } from './primitives';
import { ChargeSwatches } from './utilityColors';

export default function PeriodsView({ household }: { household: Household }) {
  const { data, resultsById, backend, auth, collectorOf } = household;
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
                  className="group grid w-full grid-cols-[minmax(0,max-content)_minmax(min-content,1fr)] items-center gap-3 px-4 py-3.5 text-left transition hover:bg-ink-50 sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-ink-900">{period.label}</span>
                      <span className="flex items-center gap-1.5">
                        <StatusBadge status={period.status} />
                        {period.settlement && <Badge tone="green">landlord paid</Badge>}
                      </span>
                    </div>
                    <p className="mt-1 flex items-start gap-2 text-xs leading-snug text-ink-500">
                      <span className="mt-[3px]">
                        <ChargeSwatches charges={period.charges} />
                      </span>
                      <span>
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
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 justify-self-end">
                    <div className="text-right">
                      <div className="whitespace-nowrap font-semibold tabular text-ink-900">
                        {formatMoney(result?.billedCents ?? 0, symbol)}
                      </div>
                      {result && result.collectibleCents > 0 && (
                        <div className="text-xs text-ink-500">
                          {result.outstandingCents > 0 ? (
                            <>
                              <span className="whitespace-nowrap tabular">
                                {formatMoney(result.outstandingCents, symbol)}
                              </span>{' '}
                              <span className="whitespace-nowrap">to collect</span>
                            </>
                          ) : (
                            <span className="whitespace-nowrap font-medium text-emerald-700">all collected</span>
                          )}
                        </div>
                      )}
                    </div>
                    <ChevronRightIcon className="size-[18px] text-ink-300 transition group-hover:text-ink-500" />
                  </div>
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
