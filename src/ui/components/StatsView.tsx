/** What the house spends, and what that works out to per person per week. */

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatMoney } from '../../domain/money';
import { buildStack, buildStats, OTHER_LABEL, type Stack } from '../../domain/stats';
import type { Household } from '../useHousehold';
import { Button, Card, Empty } from './primitives';

const SERIES_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100'];
const OTHER_COLOR = '#898781';
const GRID = '#e1e0d9';
const AXIS = '#c3c2b7';
const MUTED = '#898781';
const SURFACE = '#ffffff';

function colorFor(label: string, index: number): string {
  return label === OTHER_LABEL ? OTHER_COLOR : (SERIES_COLORS[index] ?? OTHER_COLOR);
}

export default function StatsView({ household }: { household: Household }) {
  const { data } = household;
  const symbol = data.settings.currencySymbol;

  const stats = useMemo(
    () => buildStats(data.periods, data.rooms, data.payments),
    [data.periods, data.rooms, data.payments],
  );
  const stack = useMemo(() => buildStack(stats), [stats]);

  if (stats.periods.length === 0) {
    return (
      <Card title="Spending">
        <Empty>
          Nothing to measure yet. Publish a period and the running costs show up here.
        </Empty>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card title="Utilities, per person">
        <div className="px-4 py-5 sm:px-5">
          <p className="text-xs font-medium text-ink-500">Average per person, per week</p>
          <p className="mt-1 text-5xl font-semibold tracking-tight text-ink-900">
            {formatMoney(stats.perPersonPerWeekCents, symbol)}
          </p>
          <p className="mt-2 text-sm text-ink-600">
            across {stats.periods.length} {stats.periods.length === 1 ? 'bill' : 'bills'} and{' '}
            {Math.round(stats.weeks)} weeks, counting everyone for the days they were here. Bills
            covering the same weeks are counted once.
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-ink-100 pt-4 sm:grid-cols-3">
            <Stat label="The whole house, a week" value={formatMoney(stats.perWeekCents, symbol)} />
            <Stat label="Billed in total" value={formatMoney(stats.totalBilledCents, symbol)} />
            <Stat
              label="Latest bill"
              value={formatMoney(stats.periods.at(-1)!.perPersonPerWeekCents, symbol)}
              hint={`${stats.periods.at(-1)!.label}, per person a week`}
            />
          </dl>
        </div>
      </Card>

      <SpendByMonth stack={stack} symbol={symbol} />
      <RatePerWeek stack={stack} symbol={symbol} />

      <Card title="By room" subtitle="Rooms hold different numbers of people, so the per-person column is the fair comparison.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
                <th className="py-2 pl-4 pr-3 font-medium sm:pl-5">Room</th>
                <th className="px-3 text-right font-medium">Per person, a week</th>
                <th className="px-3 text-right font-medium">The room, a week</th>
                <th className="py-2 pl-3 pr-4 text-right font-medium sm:pr-5">Billed in total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {stats.rooms.map((room) => (
                <tr key={room.roomId}>
                  <td className="py-2.5 pl-4 pr-3 sm:pl-5">
                    <span className="font-medium text-ink-800">{room.roomName}</span>
                    <span className="ml-1.5 text-xs text-ink-400">{room.houseId}</span>
                  </td>
                  <td className="px-3 text-right font-medium tabular text-ink-900">
                    {formatMoney(room.perPersonPerWeekCents, symbol)}
                  </td>
                  <td className="px-3 text-right tabular text-ink-600">
                    {formatMoney(room.perWeekCents, symbol)}
                  </td>
                  <td className="py-2.5 pl-3 pr-4 text-right tabular text-ink-600 sm:pr-5">
                    {formatMoney(room.shareCents, symbol)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-ink-500">{label}</dt>
      <dd className="mt-0.5 text-xl font-semibold text-ink-900">{value}</dd>
      {hint && <dd className="text-[11px] text-ink-400">{hint}</dd>}
    </div>
  );
}

function SpendByMonth({ stack, symbol }: { stack: Stack; symbol: string }) {
  const [box, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const height = 240;
  const padLeft = 48;
  const padRight = 12;
  const padTop = 12;
  const axisBand = 28;
  const plotWidth = Math.max(0, width - padLeft - padRight);
  const plotHeight = height - padTop - axisBand;
  const ticks = niceTicks(Math.max(...stack.periods.map((p) => p.total), 1), 4);
  const max = ticks[ticks.length - 1] ?? 1;
  const band = Math.min(plotWidth / Math.max(1, stack.periods.length), 120);
  const originX = padLeft + (plotWidth - band * stack.periods.length) / 2;
  const barWidth = Math.max(8, Math.min(24, band - 16));
  const centreOf = (index: number) => originX + band * index + band / 2;
  const yOf = (cents: number) => padTop + plotHeight - (cents / max) * plotHeight;
  const labelStep = band < 56 ? 2 : 1;

  return (
    <Card
      title="Spend by period"
      subtitle="Everything the suppliers billed in each period, split by what it was for."
      actions={
        <Button onClick={() => setShowTable((v) => !v)}>
          {showTable ? 'Hide numbers' : 'Show numbers'}
        </Button>
      }
    >
      <div className="px-4 py-4 sm:px-5">
        <Legend labels={stack.labels} />
        <div ref={box} className="relative mt-3">
          {width > 0 && (
            <svg width={width} height={height} role="img" aria-label="Spend by period">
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
                    {formatTick(tick, symbol)}
                  </text>
                </g>
              ))}

              {stack.periods.map((period, i) => {
                const centre = centreOf(i);
                const x = centre - barWidth / 2;
                let cursor = padTop + plotHeight;
                const topIndex = period.values.reduce(
                  (last, value, index) => (value > 0 ? index : last),
                  -1,
                );

                return (
                  <g key={period.periodId} opacity={hover === null || hover === i ? 1 : 0.55}>
                    {period.values.map((value, index) => {
                      if (value <= 0) return null;
                      const full = (value / max) * plotHeight;
                      const gap = index === topIndex ? 0 : 2;
                      const top = cursor - full;
                      const segmentHeight = Math.max(0, full - gap);
                      cursor = top;
                      return (
                        <path
                          key={stack.labels[index]}
                          d={
                            index === topIndex
                              ? roundedTop(x, top, barWidth, segmentHeight, 4)
                              : rect(x, top + gap, barWidth, segmentHeight)
                          }
                          fill={colorFor(stack.labels[index]!, index)}
                        />
                      );
                    })}

                    <rect
                      x={originX + band * i}
                      y={padTop}
                      width={band}
                      height={plotHeight}
                      fill="transparent"
                      tabIndex={0}
                      onPointerEnter={() => setHover(i)}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(null)}
                    />

                    {i % labelStep === 0 && (
                      <text
                        x={centre}
                        y={height - 9}
                        textAnchor="middle"
                        fontSize={11}
                        fill={MUTED}
                      >
                        {period.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}

          {hover !== null && stack.periods[hover] && (
            <Tooltip
              left={centreOf(hover)}
              width={width}
              title={stack.periods[hover]!.label}
              rows={stack.labels
                .map((label, index) => ({
                  label,
                  color: colorFor(label, index),
                  value: formatMoney(stack.periods[hover]!.values[index] ?? 0, symbol),
                  raw: stack.periods[hover]!.values[index] ?? 0,
                }))
                .filter((row) => row.raw > 0)}
              footer={`${formatMoney(stack.periods[hover]!.total, symbol)} in total`}
            />
          )}
        </div>
      </div>

      {showTable && <StackTable stack={stack} symbol={symbol} />}
    </Card>
  );
}

function RatePerWeek({ stack, symbol }: { stack: Stack; symbol: string }) {
  const [box, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);

  const height = 200;
  const padLeft = 48;
  const padRight = 52;
  const padTop = 14;
  const axisBand = 28;
  const plotWidth = Math.max(0, width - padLeft - padRight);
  const plotHeight = height - padTop - axisBand;
  const values = stack.periods.map((p) => p.perPersonPerWeekCents);
  const ticks = niceTicks(Math.max(...values, 1), 3);
  const max = ticks[ticks.length - 1] ?? 1;
  const count = stack.periods.length;
  const step = count > 1 ? Math.min(plotWidth / (count - 1), 160) : 0;
  const originX = padLeft + (plotWidth - step * (count - 1)) / 2;
  const xOf = (i: number) => (count > 1 ? originX + step * i : padLeft + plotWidth / 2);
  const yOf = (cents: number) => padTop + plotHeight - (cents / max) * plotHeight;
  const last = count - 1;

  return (
    <Card
      title="Per person, per week"
      subtitle="Each period spread over the people it covers, and the days they were here."
    >
      <div className="px-4 py-4 sm:px-5">
        <div ref={box} className="relative">
          {width > 0 && (
            <svg width={width} height={height} role="img" aria-label="Cost per person per week by period">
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
                    {formatTick(tick, symbol)}
                  </text>
                </g>
              ))}

              {hover !== null && (
                <line
                  x1={xOf(hover)}
                  x2={xOf(hover)}
                  y1={padTop}
                  y2={padTop + plotHeight}
                  stroke={AXIS}
                  strokeWidth={1}
                />
              )}

              <path
                d={values.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i)},${yOf(v)}`).join(' ')}
                fill="none"
                stroke={SERIES_COLORS[0]}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {values.map((value, i) => (
                <circle
                  key={stack.periods[i]!.periodId}
                  cx={xOf(i)}
                  cy={yOf(value)}
                  r={i === last || hover === i ? 4.5 : 3}
                  fill={SERIES_COLORS[0]}
                  stroke={SURFACE}
                  strokeWidth={2}
                />
              ))}

              <text
                x={xOf(last) + 10}
                y={yOf(values[last] ?? 0) + 4}
                fontSize={12}
                fontWeight={600}
                fill="#252b38"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatMoney(values[last] ?? 0, symbol)}
              </text>

              {stack.periods.map((period, i) => (
                <g key={period.periodId}>
                  <rect
                    x={xOf(i) - Math.max(12, step / 2)}
                    y={padTop}
                    width={Math.max(24, step)}
                    height={plotHeight}
                    fill="transparent"
                    tabIndex={0}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                  />
                  {(i === 0 || i === last) && (
                    <text
                      x={xOf(i)}
                      y={height - 9}
                      textAnchor={i === 0 ? 'start' : 'middle'}
                      fontSize={11}
                      fill={MUTED}
                    >
                      {period.label}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          )}

          {hover !== null && stack.periods[hover] && (
            <Tooltip
              left={xOf(hover)}
              width={width}
              title={stack.periods[hover]!.label}
              rows={[
                {
                  label: 'Per person, a week',
                  color: SERIES_COLORS[0]!,
                  value: formatMoney(values[hover] ?? 0, symbol),
                  raw: values[hover] ?? 0,
                },
              ]}
              footer={`${formatMoney(stack.periods[hover]!.total, symbol)} billed in that period`}
            />
          )}
        </div>
      </div>
    </Card>
  );
}

function Legend({ labels }: { labels: string[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {labels.map((label, index) => (
        <li key={label} className="flex items-center gap-1.5 text-xs text-ink-600">
          <span
            className="size-2.5 shrink-0 rounded-[2px]"
            style={{ background: colorFor(label, index) }}
            aria-hidden
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

function StackTable({ stack, symbol }: { stack: Stack; symbol: string }) {
  return (
    <div className="overflow-x-auto border-t border-ink-100">
      <table className="w-full min-w-[32rem] text-sm">
        <thead>
          <tr className="border-b border-ink-100 text-left text-xs uppercase tracking-wide text-ink-400">
            <th className="py-2 pl-4 pr-3 font-medium sm:pl-5">Period</th>
            {stack.labels.map((label) => (
              <th key={label} className="px-3 text-right font-medium">
                {label}
              </th>
            ))}
            <th className="px-3 text-right font-medium text-ink-600">Total</th>
            <th className="py-2 pl-3 pr-4 text-right font-medium sm:pr-5">Each, a week</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {stack.periods.map((period) => (
            <tr key={period.periodId}>
              <td className="py-2 pl-4 pr-3 font-medium text-ink-800 sm:pl-5">{period.label}</td>
              {period.values.map((value, index) => (
                <td key={stack.labels[index]} className="px-3 text-right tabular text-ink-600">
                  {value > 0 ? formatMoney(value, symbol) : <span className="text-ink-300">—</span>}
                </td>
              ))}
              <td className="px-3 text-right font-medium tabular text-ink-900">
                {formatMoney(period.total, symbol)}
              </td>
              <td className="py-2 pl-3 pr-4 text-right tabular text-ink-600 sm:pr-5">
                {formatMoney(period.perPersonPerWeekCents, symbol)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
  footer: string;
}) {
  const clamped = Math.min(Math.max(left, 90), Math.max(90, width - 90));
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 w-44 -translate-x-1/2 rounded-xl border border-ink-200 bg-white p-3 text-xs shadow-lg"
      style={{ left: clamped }}
    >
      <p className="font-medium text-ink-900">{title}</p>
      <ul className="mt-1.5 space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5 text-ink-500">
              <span
                className="h-0.5 w-3 shrink-0 rounded-full"
                style={{ background: row.color }}
                aria-hidden
              />
              <span className="truncate">{row.label}</span>
            </span>
            <span className="shrink-0 font-semibold tabular text-ink-900">{row.value}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 border-t border-ink-100 pt-1.5 text-ink-500">{footer}</p>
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
  const step =
    [1, 2, 2.5, 5, 10].map((s) => s * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  const top = Math.ceil(maxValue / step) * step;

  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(value);
  return ticks;
}

function formatTick(cents: number, symbol: string): string {
  return `${symbol}${Math.round(cents / 100).toLocaleString()}`;
}
