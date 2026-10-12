/** What the house spends, in the terms people care about. */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { BillLook } from '../../domain/billKinds';
import { formatMoney } from '../../domain/money';
import {
  buildBills,
  buildStats,
  forHouse,
  lastMonths,
  monthValues,
  monthsBefore,
  OTHER_LABEL,
  summarise,
  type BillSpend,
  type Measure,
  type MonthStats,
  type Summary,
} from '../../domain/stats';
import { usePinnedBar } from '../pinned';
import type { Household } from '../useHousehold';
import { BillName, Card, Empty, formatDateRange, Segmented } from './primitives';
import { BillMark, CATEGORY_COLORS, OTHER_COLOR, SPARE_COLORS } from './utilityColors';

const ACCENT = 'var(--chart-ink)';
const DE_EMPHASIS = 'var(--chart-deemph)';
const GRID = 'var(--chart-grid)';
const AXIS = 'var(--chart-axis)';
const MUTED = 'var(--chart-muted)';
const INK = 'var(--chart-ink)';

const ALL_HOUSES = 'all';
const ALL_KINDS = 'all';

const RANGES = [
  { months: 3, label: '3 months' },
  { months: 6, label: '6 months' },
  { months: 12, label: '12 months' },
  { months: 0, label: 'All' },
] as const;

function colorFor(label: string, index: number): string {
  if (label === OTHER_LABEL) return OTHER_COLOR;
  return (
    CATEGORY_COLORS.find((c) => c.match.test(label))?.color ??
    SPARE_COLORS[index % SPARE_COLORS.length] ??
    OTHER_COLOR
  );
}

export default function StatsView({ household }: { household: Household }) {
  const { data, myRoomId, lookOf } = household;
  const symbol = data.settings.currencySymbol;
  const locale = data.settings.locale;

  const everyone = useMemo(
    () => buildStats(data.periods, data.rooms, data.payments),
    [data.periods, data.rooms, data.payments],
  );

  const houses = data.houses.filter((h) => everyone.rooms.some((r) => r.houseId === h.id));
  const myHouse = data.rooms.find((r) => r.id === myRoomId)?.houseId ?? null;
  const [houseChoice, setHouseChoice] = useState<string>(myHouse ?? ALL_HOUSES);
  const house = houses.some((h) => h.id === houseChoice) ? houseChoice : null;
  const houseName = house ? `house ${data.houses.find((h) => h.id === house)?.name ?? house}` : null;
  const stats = useMemo(() => forHouse(everyone, house), [everyone, house]);

  const [range, setRange] = useState<number>(12);
  const count = range;

  const months = useMemo(() => lastMonths(stats, count), [stats, count]);
  const bills = useMemo(() => {
    const inHouse = house
      ? new Set(data.rooms.filter((r) => r.houseId === house).map((r) => r.id))
      : null;
    const periodsById = new Map(data.periods.map((period) => [period.id, period]));
    return buildBills(data.periods, data.rooms, data.payments, stats.categories, inHouse).map((bill) => {
      const look = lookOf(periodsById.get(bill.periodId)!);
      return { ...bill, kind: look.kind?.name ?? bill.kind, look };
    });
  }, [data.periods, data.rooms, data.payments, stats.categories, house, lookOf]);
  const summary = useMemo(() => summarise(stats, months), [stats, months]);
  const before = useMemo(() => {
    const previous = monthsBefore(stats, count);
    return previous.length ? summarise(stats, previous) : null;
  }, [stats, count]);

  const pinned = usePinnedBar();
  const page = useRef<HTMLDivElement>(null);
  const place = useRef<{ section: string; top: number } | null>(null);
  const holdPlace = () => {
    place.current = null;
    const bar = pinned.bar.current;
    if (!pinned.floating || !bar || !page.current) return;
    const below = bar.getBoundingClientRect().bottom;
    let reading: HTMLElement | undefined;
    let most = 0;
    for (const section of page.current.querySelectorAll<HTMLElement>('[data-section]')) {
      const box = section.getBoundingClientRect();
      const seen = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, below);
      if (seen > most) {
        most = seen;
        reading = section;
      }
    }
    if (reading) {
      place.current = { section: reading.dataset.section!, top: reading.getBoundingClientRect().top };
    }
  };
  useLayoutEffect(() => {
    const held = place.current;
    place.current = null;
    const section = held && page.current?.querySelector(`[data-section="${held.section}"]`);
    if (held && section) window.scrollBy(0, section.getBoundingClientRect().top - held.top);
  }, [houseChoice, range]);
  const chooseHouse = (next: string) => {
    holdPlace();
    setHouseChoice(next);
  };
  const chooseRange = (next: number) => {
    holdPlace();
    setRange(next);
  };

  if (stats.months.length === 0) {
    return (
      <Card title="Spending">
        <Empty>Nothing to measure yet. Publish a bill and the running costs show up here.</Empty>
      </Card>
    );
  }

  const myRoom = myRoomId ? summary.rooms.find((r) => r.roomId === myRoomId) : undefined;
  const rangeName =
    count === 0 || count >= stats.months.length
      ? 'since the first bill'
      : `over the last ${count} months`;
  const billsInRange = bills.filter(
    (bill) =>
      bill.endDate.slice(0, 7) >= (months[0]?.key ?? '') &&
      bill.endDate.slice(0, 7) <= (months.at(-1)?.key ?? ''),
  );
  const houseOptions = [
    ...houses.map((h) => ({ value: h.id, label: `House ${h.name}` })),
    { value: ALL_HOUSES, label: houses.length === 2 ? 'Both' : 'All' },
  ];

  return (
    <div ref={page} className="space-y-4 [overflow-anchor:none]">
      {(stats.months.length > 1 || houses.length > 1) && (
        <div
          ref={pinned.ref}
          className={`sticky z-10 -mx-4 -mt-2 mb-2 border-b bg-ground px-4 py-2 transition-[border-color,box-shadow] **:scroll-mt-0 sm:-mx-6 sm:px-6 ${
            pinned.floating
              ? 'border-ink-200 shadow-[0_8px_12px_-10px_rgba(30,34,45,0.45)]'
              : 'border-transparent'
          }`}
          style={{ top: 'var(--pinned-top)' }}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {houses.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="w-9 shrink-0 text-xs font-medium text-ink-500">For</span>
                <Segmented
                  label="Which house"
                  options={houseOptions}
                  value={house ?? ALL_HOUSES}
                  onChange={chooseHouse}
                />
              </div>
            )}
            {stats.months.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="w-9 shrink-0 text-xs font-medium text-ink-500">Show</span>
                <Segmented
                  label="Months shown"
                  options={RANGES.map((r) => ({ value: r.months, label: r.label }))}
                  value={count}
                  onChange={chooseRange}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <div data-section="headline">
        <Headline
          summary={summary}
          before={before}
          count={count}
          rangeName={rangeName}
          houseName={houseName}
          myRoom={myRoom}
          symbol={symbol}
        />
      </div>

      <div data-section="months">
        <MonthByMonth
          months={months}
          categories={stats.categories}
          myRoomId={myRoom ? myRoomId : null}
          houseName={houseName}
          symbol={symbol}
          locale={locale}
        />
      </div>

      {billsInRange.length > 0 && (
        <div data-section="bills">
          <BillByBill bills={billsInRange} categories={stats.categories} symbol={symbol} locale={locale} />
        </div>
      )}

      {summary.rooms.length > 1 && (
        <div data-section="rooms">
          <RoomByRoom summary={summary} myRoomId={myRoomId} symbol={symbol} />
        </div>
      )}
    </div>
  );
}

function Headline({
  summary,
  before,
  count,
  rangeName,
  houseName,
  myRoom,
  symbol,
}: {
  summary: Summary;
  before: Summary | null;
  count: number;
  rangeName: string;
  houseName: string | null;
  myRoom?: Summary['rooms'][number];
  symbol: string;
}) {
  const delta = before ? summary.perPersonPerWeekCents - before.perPersonPerWeekCents : null;
  const parts = summary.categories
    .map((category, index) => ({ ...category, color: colorFor(category.label, index) }))
    .filter((category) => category.perPersonPerWeekCents > 0)
    .sort((a, b) => b.perPersonPerWeekCents - a.perPersonPerWeekCents);
  const steady = delta !== null && Math.abs(delta) < Math.max(50, before!.perPersonPerWeekCents * 0.02);

  return (
    <Card>
      <div className="px-4 py-5 sm:px-5">
        <p className="text-xs font-medium text-ink-500">
          {houseName ? `One person in ${houseName} pays about` : 'One person pays about'}
        </p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-5xl font-bold tracking-tight text-ink-900">
            {formatMoney(summary.perPersonPerWeekCents, symbol)}
          </span>
          <span className="text-lg font-medium text-ink-500">a week</span>
        </p>

        {delta !== null && (
          <p className="mt-2 text-sm font-medium text-ink-700">
            {steady ? (
              <>About the same as the {count} months before</>
            ) : (
              <>
                <span aria-hidden>{delta > 0 ? '↑' : '↓'}</span>{' '}
                {formatMoney(Math.abs(delta), symbol)} {delta > 0 ? 'more' : 'less'} than the{' '}
                {count} months before
              </>
            )}
          </p>
        )}

        <p className="mt-1 text-sm text-ink-500">{capitalise(rangeName)}.</p>

        {parts.length > 0 && (
          <div className="mt-5">
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {parts.map((part) => (
                <span
                  key={part.label}
                  className="h-full min-w-1"
                  style={{ flexGrow: part.perPersonPerWeekCents, background: part.color }}
                />
              ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 text-[13px]">
              {parts.map((part) => (
                <li key={part.label} className="flex min-w-0 items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: part.color }} aria-hidden />
                  <span className="truncate text-ink-600">{part.label}</span>
                  <span className="ml-auto tabular text-ink-900">
                    {formatMoney(part.perPersonPerWeekCents, symbol)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-ink-100 pt-4 sm:grid-cols-3">
          {myRoom && (
            <Stat
              label="Your room, a week"
              value={formatMoney(myRoom.perWeekCents, symbol)}
              hint={`${formatMoney(myRoom.perPersonPerWeekCents, symbol)} each for ${myRoom.persons} ${myRoom.persons === 1 ? 'person' : 'people'}`}
            />
          )}
          <Stat
            label={houseName ? `All of ${houseName}, a week` : 'Everyone, a week'}
            value={formatMoney(summary.perWeekCents, symbol)}
          />
          <Stat
            label="Billed in these months"
            value={formatMoney(summary.totalCents, symbol)}
            hint={`${summary.months.length} ${summary.months.length === 1 ? 'month' : 'months'}`}
          />
        </dl>
      </div>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-ink-500">{label}</dt>
      <dd className="mt-0.5 font-display text-xl font-semibold text-ink-900">{value}</dd>
      {hint && <dd className="text-[11px] text-ink-500">{hint}</dd>}
    </div>
  );
}

const MEASURE_TEXT: Record<Measure, { label: string; subtitle: string }> = {
  house: {
    label: 'Whole house',
    subtitle: 'What each month cost the house, bills spread over the days they cover.',
  },
  person: {
    label: 'Per person',
    subtitle: 'One person, a week.',
  },
  room: {
    label: 'Your room',
    subtitle: "Your room's share.",
  },
};

function MonthByMonth({
  months,
  categories,
  myRoomId,
  houseName,
  symbol,
  locale,
}: {
  months: MonthStats[];
  categories: string[];
  myRoomId: string | null;
  houseName: string | null;
  symbol: string;
  locale: string;
}) {
  const [measure, setMeasure] = useState<Measure>('house');
  const [only, setOnly] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [box, width] = useWidth();

  const active = measure === 'room' && !myRoomId ? 'house' : measure;
  const shown = only && categories.includes(only) ? only : null;
  const rows = months.map((month) => {
    const values = monthValues(month, active, myRoomId).map((value, index) =>
      shown === null || categories[index] === shown ? value : 0,
    );
    const waiting = shown === null ? month.waitingOn : month.waitingOn.filter((l) => l === shown);
    return { month, values, waiting, total: values.reduce((a, b) => a + b, 0) };
  });

  const complete = rows.filter((row) => row.waiting.length === 0 && row.total > 0);
  const average = complete.length > 1 ? complete.reduce((a, r) => a + r.total, 0) / complete.length : null;
  const anyWaiting = rows.some((row) => row.waiting.length > 0);

  const height = 240;
  const padLeft = 48;
  const padRight = 12;
  const padTop = 18;
  const axisBand = 34;
  const plotWidth = Math.max(0, width - padLeft - padRight);
  const plotHeight = height - padTop - axisBand;
  const ticks = niceTicks(Math.max(...rows.map((r) => r.total), average ?? 0, 1), 4);
  const max = ticks[ticks.length - 1] ?? 1;
  const band = Math.min(plotWidth / Math.max(1, rows.length), 96);
  const originX = padLeft + (plotWidth - band * rows.length) / 2;
  const barWidth = Math.max(4, Math.min(24, band - 8));
  const centreOf = (index: number) => originX + band * index + band / 2;
  const yOf = (cents: number) => padTop + plotHeight - (cents / max) * plotHeight;
  const labelStep = band < 26 ? 3 : band < 40 ? 2 : 1;
  const lastIndex = rows.length - 1;

  const measures = (Object.keys(MEASURE_TEXT) as Measure[]).filter((m) => m !== 'room' || myRoomId);
  const text = (m: Measure) =>
    m === 'house'
      ? {
          label: houseName ? capitalise(houseName) : 'Everyone',
          subtitle: 'Bills spread over the days they cover.',
        }
      : MEASURE_TEXT[m];

  return (
    <Card title="Month by month" subtitle={text(active).subtitle}>
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <Segmented
          label="What the columns show"
          options={measures.map((m) => ({ value: m, label: text(m).label }))}
          value={active}
          onChange={setMeasure}
        />

        <ul className="flex flex-wrap gap-1.5">
          {categories.map((label, index) => {
            const on = shown === null || shown === label;
            return (
              <li key={label}>
                <button
                  type="button"
                  aria-pressed={shown === label}
                  onClick={() => setOnly((current) => (current === label ? null : label))}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                    shown === label
                      ? 'border-ink-400 bg-ink-50 font-medium text-ink-900'
                      : 'border-ink-200 text-ink-600 hover:bg-ink-50'
                  } ${on ? '' : 'opacity-50'}`}
                >
                  <span
                    className="size-2.5 shrink-0 rounded-[2px]"
                    style={{ background: colorFor(label, index) }}
                    aria-hidden
                  />
                  {label}
                </button>
              </li>
            );
          })}
        </ul>

        <div ref={box} className="relative">
          {width > 0 && (
            <svg width={width} height={height} role="img" aria-label={`Month by month, ${text(active).label}`}>
              {ticks.map((tick) => (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={yOf(tick)}
                    y2={yOf(tick)}
                    stroke={tick === 0 ? AXIS : GRID}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={yOf(tick) + 4}
                    textAnchor="end"
                    fontSize={11}
                    fill={MUTED}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatTick(tick, symbol, active === 'person')}
                  </text>
                </g>
              ))}

              {rows.map((row, i) => {
                const centre = centreOf(i);
                const x = centre - barWidth / 2;
                let cursor = padTop + plotHeight;
                const topIndex = row.values.reduce((last, value, index) => (value > 0 ? index : last), -1);
                const waiting = row.waiting.length > 0;
                const faded = hover !== null && hover !== i;

                return (
                  <g key={row.month.key}>
                    <g opacity={(waiting ? 0.45 : 1) * (faded ? 0.6 : 1)}>
                      {row.values.map((value, index) => {
                        if (value <= 0) return null;
                        const full = (value / max) * plotHeight;
                        const gap = index === topIndex ? 0 : 2;
                        const top = cursor - full;
                        const segmentHeight = Math.max(0, full - gap);
                        cursor = top;
                        return (
                          <path
                            key={categories[index]}
                            d={
                              index === topIndex
                                ? roundedTop(x, top, barWidth, segmentHeight, 4)
                                : rect(x, top + gap, barWidth, segmentHeight)
                            }
                            fill={colorFor(categories[index]!, index)}
                          />
                        );
                      })}
                    </g>

                    {i % labelStep === 0 || i === lastIndex ? (
                      <MonthLabel
                        x={centre}
                        y={height - axisBand + 16}
                        monthKey={row.month.key}
                        withYear={i === 0 || row.month.key.endsWith('-01')}
                        locale={locale}
                      />
                    ) : null}

                    <rect
                      x={originX + band * i}
                      y={padTop}
                      width={band}
                      height={plotHeight + axisBand}
                      fill="transparent"
                      tabIndex={0}
                      aria-label={`${monthName(row.month.key, locale)}: ${formatMoney(row.total, symbol)}`}
                      className="outline-none"
                      onPointerEnter={(event: PointerEvent) => event.pointerType === 'mouse' && setHover(i)}
                      onPointerLeave={(event: PointerEvent) => event.pointerType === 'mouse' && setHover(null)}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(null)}
                    />
                  </g>
                );
              })}

              {average !== null && (
                <g pointerEvents="none">
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={yOf(average)}
                    y2={yOf(average)}
                    stroke={INK}
                    strokeOpacity={0.5}
                    strokeWidth={1}
                  />
                </g>
              )}
            </svg>
          )}

          {hover !== null && rows[hover] && (
            <Tooltip
              left={centreOf(hover)}
              width={width}
              title={monthName(rows[hover]!.month.key, locale)}
              rows={categories
                .map((label, index) => ({
                  label,
                  color: colorFor(label, index),
                  value: formatValue(rows[hover]!.values[index] ?? 0, symbol, active),
                  raw: rows[hover]!.values[index] ?? 0,
                }))
                .filter((row) => row.raw > 0)}
              footer={[
                `${formatValue(rows[hover]!.total, symbol, active)} in all`,
                ...(rows[hover]!.waiting.length
                  ? [`Still waiting on the ${listOf(rows[hover]!.waiting.map((l) => l.toLowerCase()))} bill`]
                  : []),
              ]}
            />
          )}
        </div>

        {(average !== null || anyWaiting) && (
          <div className="space-y-1 text-xs text-ink-500">
            {average !== null && (
              <p className="flex items-center gap-2">
                <span className="h-px w-4 shrink-0" style={{ background: INK, opacity: 0.5 }} aria-hidden />
                Average of the full months:{' '}
                <span className="font-semibold tabular text-ink-900">{formatValue(average, symbol, active)}</span>
              </p>
            )}
            {anyWaiting && <p>Faded months are still waiting on a bill.</p>}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="text-sm font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
          aria-expanded={showTable}
        >
          {showTable ? '− Hide the numbers' : '+ See the numbers month by month'}
        </button>
      </div>

      {showTable && (
        <MonthTable rows={rows} categories={categories} symbol={symbol} measure={active} locale={locale} />
      )}
    </Card>
  );
}

function MonthLabel({
  x,
  y,
  monthKey,
  withYear,
  locale,
}: {
  x: number;
  y: number;
  monthKey: string;
  withYear: boolean;
  locale: string;
}) {
  const date = new Date(`${monthKey}-01T00:00:00Z`);
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={11} fill={MUTED}>
      {date.toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' })}
      {withYear && (
        <tspan x={x} dy={13} fontSize={10}>
          {date.getUTCFullYear()}
        </tspan>
      )}
    </text>
  );
}

function MonthTable({
  rows,
  categories,
  symbol,
  measure,
  locale,
}: {
  rows: Array<{ month: MonthStats; values: number[]; waiting: string[]; total: number }>;
  categories: string[];
  symbol: string;
  measure: Measure;
  locale: string;
}) {
  return (
    <div className="overflow-x-auto border-t border-ink-100">
      <table className="w-full min-w-[30rem] text-sm">
        <thead>
          <tr className="border-b border-ink-100 text-left text-xs text-ink-500">
            <th className="sticky left-0 z-[1] w-0 bg-white py-2 pl-4 pr-3 font-medium sm:pl-5">
              Month
            </th>
            {categories.map((label) => (
              <th key={label} className="px-3 text-right font-medium">
                {label}
              </th>
            ))}
            <th className="py-2 pl-3 pr-4 text-right font-medium text-ink-600 sm:pr-5">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {[...rows].reverse().map((row) => (
            <tr key={row.month.key}>
              <td
                className={`sticky left-0 z-[1] w-0 whitespace-nowrap bg-white py-2 pl-4 pr-3 font-medium sm:pl-5 ${
                  row.waiting.length > 0 ? 'text-ink-400' : 'text-ink-800'
                }`}
                title={row.waiting.length > 0 ? 'Still waiting on a bill' : undefined}
              >
                {shortMonthName(row.month.key, locale)}
                {row.waiting.length > 0 && <span className="sr-only"> (still waiting on a bill)</span>}
              </td>
              {row.values.map((value, index) => (
                <td key={categories[index]} className="px-3 text-right tabular text-ink-600">
                  {value > 0 ? formatValue(value, symbol, measure) : <span className="text-ink-300">-</span>}
                </td>
              ))}
              <td className="py-2 pl-3 pr-4 text-right font-medium tabular text-ink-900 sm:pr-5">
                {formatValue(row.total, symbol, measure)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BillByBill({
  bills,
  categories,
  symbol,
  locale,
}: {
  bills: Array<BillSpend & { look: BillLook }>;
  categories: string[];
  symbol: string;
  locale: string;
}) {
  const [kind, setKind] = useState<string>(ALL_KINDS);
  const [only, setOnly] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);
  const kinds = [...new Set(bills.map((bill) => bill.kind).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
  const shown = only && categories.includes(only) ? only : null;
  const inUse = (list: BillSpend[]) =>
    categories.filter((_, index) => list.some((bill) => (bill.values[index] ?? 0) > 0));

  const ofKind = bills.filter((bill) => kind === ALL_KINDS || bill.kind === kind);
  const chips = inUse(ofKind);
  const rows = ofKind
    .map((bill) => {
      const values = bill.values.map((value, index) =>
        shown === null || categories[index] === shown ? value : 0,
      );
      return { ...bill, values, total: values.reduce((a, b) => a + b, 0) };
    })
    .filter((bill) => bill.total > 0);
  const biggest = Math.max(1, ...rows.map((bill) => bill.total));

  return (
    <Card title="Bill by bill" subtitle="Each bill as it came, newest first.">
      <div className="space-y-4 px-4 py-4 sm:px-5">
        {kinds.length > 1 && (
          <Segmented
            label="Which bills"
            options={[
              { value: ALL_KINDS, label: 'All bills' },
              ...kinds.map((label) => ({ value: label, label })),
            ]}
            value={kind}
            onChange={(next) => {
              setKind(next);
              setOnly(null);
            }}
          />
        )}

        {chips.length > 1 && (
          <ul className="flex flex-wrap gap-1.5">
            {chips.map((label) => {
              const index = categories.indexOf(label);
              const on = shown === null || shown === label;
              return (
                <li key={label}>
                  <button
                    type="button"
                    aria-pressed={shown === label}
                    onClick={() => setOnly((current) => (current === label ? null : label))}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                      shown === label
                        ? 'border-ink-400 bg-ink-50 font-medium text-ink-900'
                        : 'border-ink-200 text-ink-600 hover:bg-ink-50'
                    } ${on ? '' : 'opacity-50'}`}
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={{ background: colorFor(label, index) }}
                      aria-hidden
                    />
                    {label}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-ink-500">No bills match that.</p>
        ) : (
          <ul className="space-y-3.5">
            {rows.map((bill) => (
              <li key={bill.periodId}>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <BillMark look={bill.look} size="sm" />
                    <span className="min-w-0 truncate text-sm font-medium text-ink-900">
                      <BillName label={bill.label} locale={locale} />
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular text-ink-900">
                    {formatMoney(bill.total, symbol)}
                  </span>
                </div>
                <div
                  className="mt-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-r-[4px]"
                  style={{ width: `${Math.max(2, (bill.total / biggest) * 100)}%` }}
                  aria-hidden
                >
                  {bill.values.map((value, index) =>
                    value > 0 ? (
                      <div
                        key={categories[index]}
                        style={{ flexGrow: value, background: colorFor(categories[index]!, index) }}
                      />
                    ) : null,
                  )}
                </div>
                <p className="mt-1 text-xs text-ink-500">
                  {formatDateRange(bill.startDate, bill.endDate, locale)}
                </p>
              </li>
            ))}
          </ul>
        )}

        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="text-sm font-medium text-ink-600 underline-offset-2 hover:text-ink-900 hover:underline"
            aria-expanded={showTable}
          >
            {showTable ? '− Hide the numbers' : '+ See the numbers bill by bill'}
          </button>
        )}
      </div>

      {showTable && rows.length > 0 && (
        <BillTable rows={rows} categories={inUse(rows)} allCategories={categories} symbol={symbol} />
      )}
    </Card>
  );
}

function BillTable({
  rows,
  categories,
  allCategories,
  symbol,
}: {
  rows: BillSpend[];
  categories: string[];
  allCategories: string[];
  symbol: string;
}) {
  return (
    <div className="overflow-x-auto border-t border-ink-100">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink-100 text-left text-xs text-ink-500">
            <th className="sticky left-0 z-[1] w-0 bg-white py-2 pl-4 pr-3 font-medium sm:pl-5">Bill</th>
            {categories.map((label) => (
              <th key={label} className="px-3 text-right font-medium">
                {label}
              </th>
            ))}
            {categories.length > 1 && (
              <th className="py-2 pl-3 pr-4 text-right font-medium text-ink-600 sm:pr-5">Total</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((bill) => (
            <tr key={bill.periodId}>
              <td className="sticky left-0 z-[1] w-0 whitespace-nowrap bg-white py-2 pl-4 pr-3 font-medium text-ink-800 sm:pl-5">
                {bill.label}
              </td>
              {categories.map((label) => {
                const value = bill.values[allCategories.indexOf(label)] ?? 0;
                return (
                  <td key={label} className="px-3 text-right tabular text-ink-600">
                    {value > 0 ? formatMoney(value, symbol) : <span className="text-ink-300">-</span>}
                  </td>
                );
              })}
              {categories.length > 1 && (
                <td className="py-2 pl-3 pr-4 text-right font-medium tabular text-ink-900 sm:pr-5">
                  {formatMoney(bill.total, symbol)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoomByRoom({
  summary,
  myRoomId,
  symbol,
}: {
  summary: Summary;
  myRoomId: string | null;
  symbol: string;
}) {
  const rates = summary.rooms.map((r) => r.perPersonPerWeekCents);
  const alike = Math.max(...rates) - Math.min(...rates) <= Math.max(...rates) * 0.02;
  const [measure, setMeasure] = useState<'person' | 'room'>(alike ? 'room' : 'person');
  const valueOf = (room: Summary['rooms'][number]) =>
    measure === 'person' ? room.perPersonPerWeekCents : room.perWeekCents;
  const rooms = [...summary.rooms].sort((a, b) => valueOf(b) - valueOf(a));
  const biggest = Math.max(1, ...rooms.map(valueOf));
  const hasMine = rooms.some((r) => r.roomId === myRoomId);

  return (
    <Card
      title="Room by room"
      subtitle={
        measure === 'person'
          ? 'A week, per person, so rooms of any size compare.'
          : 'A week, everyone in the room together.'
      }
    >
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <Segmented
          label="How rooms are compared"
          options={[
            { value: 'person' as const, label: 'Per person' },
            { value: 'room' as const, label: 'Whole room' },
          ]}
          value={measure}
          onChange={setMeasure}
        />
        <ul className="space-y-3">
          {rooms.map((room) => {
            const mine = room.roomId === myRoomId;
            return (
              <li key={room.roomId}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">
                    <span className={mine ? 'font-semibold text-ink-900' : 'font-medium text-ink-800'}>
                      {mine ? `${room.roomName} (you)` : room.roomName}
                    </span>
                    <span className="ml-1.5 text-xs text-ink-400">
                      {room.persons} {room.persons === 1 ? 'person' : 'people'}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular text-ink-900">
                    {formatMoney(valueOf(room), symbol)}
                  </span>
                </div>
                <div className="mt-1 h-2 w-full" aria-hidden>
                  <div
                    className="h-full rounded-r-[4px]"
                    style={{
                      width: `${Math.max(1, (valueOf(room) / biggest) * 100)}%`,
                      background: !hasMine || mine ? ACCENT : DE_EMPHASIS,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

interface TooltipRow {
  label: string;
  color: string;
  value: string;
  raw: number;
}

function Tooltip({
  left,
  width,
  title,
  rows,
  footer,
}: {
  left: number;
  width: number;
  title: string;
  rows: TooltipRow[];
  footer: string[];
}) {
  const clamped = Math.min(Math.max(left, 96), Math.max(96, width - 96));
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 w-48 -translate-x-1/2 rounded-xl border border-ink-200 bg-white p-3 text-xs shadow-lg"
      style={{ left: clamped }}
    >
      <p className="font-medium text-ink-900">{title}</p>
      <ul className="mt-1.5 space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5 text-ink-500">
              <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: row.color }} aria-hidden />
              <span className="truncate">{row.label}</span>
            </span>
            <span className="shrink-0 font-semibold tabular text-ink-900">{row.value}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 space-y-0.5 border-t border-ink-100 pt-1.5 text-ink-500">
        {footer.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  );
}

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry?.contentRect.width ?? 0);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

function rect(x: number, y: number, w: number, h: number): string {
  return `M${x},${y} h${w} v${h} h${-w} Z`;
}

function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  const radius = Math.min(r, h, w / 2);
  return `M${x},${y + h} v${-(h - radius)} a${radius},${radius} 0 0 1 ${radius},${-radius} h${w - radius * 2} a${radius},${radius} 0 0 1 ${radius},${radius} v${h - radius} Z`;
}

function niceTicks(maxValue: number, count: number): number[] {
  if (!Number.isFinite(maxValue) || maxValue <= 0) return [0, 100];
  const rough = maxValue / Math.max(1, count);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  const top = Math.ceil(maxValue / step) * step;

  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(value);
  return ticks;
}

function formatTick(cents: number, symbol: string, small: boolean): string {
  if (small && cents < 10_000 && cents % 100 !== 0) return formatMoney(cents, symbol);
  return `${symbol}${Math.round(cents / 100).toLocaleString()}`;
}

function formatValue(cents: number, symbol: string, measure: Measure): string {
  const money = formatMoney(Math.round(cents), symbol);
  return measure === 'person' ? `${money}/wk` : money;
}

function shortMonthName(key: string, locale: string): string {
  return new Date(`${key}-01T00:00:00Z`).toLocaleDateString(locale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function monthName(key: string, locale: string): string {
  return new Date(`${key}-01T00:00:00Z`).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function listOf(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
