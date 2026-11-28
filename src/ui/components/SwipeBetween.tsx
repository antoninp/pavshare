/** A bill that a sideways swipe moves on from, to the one before or after it. */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BillLook } from '../../domain/billKinds';
import { useSwipeBetween } from '../swipeBetween';
import { swipeTipDone, useSwipeTip } from '../swipeTip';
import { ArrowsLeftRightIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from './icons';
import { BillName } from './primitives';
import { BillMark } from './utilityColors';

export interface SwipeNeighbour {
  id: string;
  label: string;
  look: Pick<BillLook, 'color' | 'icon'>;
}

export default function SwipeBetween({
  current,
  currentLabel,
  previous,
  next,
  onGo,
  locale,
  buttons = false,
  className,
  children,
}: {
  current: string;
  currentLabel: string;
  previous: SwipeNeighbour | null;
  next: SwipeNeighbour | null;
  onGo: (id: string) => void;
  locale: string;
  buttons?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const swipe = useSwipeBetween({
    current,
    previous: previous?.id ?? null,
    next: next?.id ?? null,
    onGo,
    onSwiped: swipeTipDone,
  });
  const tip = useSwipeTip() && !!(previous || next);

  const peeked = useRef(false);
  useEffect(() => {
    if (!tip || peeked.current) return;
    const timer = setTimeout(() => {
      peeked.current = true;
      swipe.peek();
    }, 900);
    return () => clearTimeout(timer);
  }, [tip, swipe.peek]);

  const [said, setSaid] = useState('');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaid(currentLabel);
  }, [current, currentLabel]);

  const cue = (side: 'previous' | 'next', bill: SwipeNeighbour | null) =>
    bill && (
      <div
        ref={side === 'previous' ? swipe.previousCue : swipe.nextCue}
        aria-hidden
        className={`pointer-events-none fixed top-1/2 z-20 flex max-w-[65vw] items-center gap-1.5 rounded-full bg-white py-1.5 text-sm font-semibold text-ink-700 opacity-0 shadow-[0_6px_20px_rgba(22,27,32,0.18)] ring-1 ring-ink-200 transition-colors data-ready:bg-ink-900 data-ready:text-white data-ready:ring-ink-900 sm:hidden ${
          side === 'previous' ? 'left-3 pl-1.5 pr-3' : 'right-3 pl-3 pr-1.5'
        }`}
        style={{ transform: `translate(${side === 'previous' ? -12 : 12}px, -50%)` }}
      >
        {side === 'previous' && <ChevronLeftIcon className="size-4" />}
        <BillMark look={bill.look} size="sm" round />
        <span className="min-w-0 truncate">
          <BillName label={bill.label} locale={locale} />
        </span>
        {side === 'next' && <ChevronRightIcon className="size-4" />}
      </div>
    );

  const button = (side: 'previous' | 'next', bill: SwipeNeighbour | null) =>
    bill ? (
      <button
        type="button"
        onClick={() => swipe.go(side)}
        className={`flex min-h-11 min-w-0 items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-ink-700 ring-1 ring-inset ring-ink-200 transition hover:ring-ink-300 active:scale-[0.98] ${
          side === 'next' ? 'justify-end text-right sm:col-start-2' : 'text-left'
        }`}
      >
        {side === 'previous' && <ChevronLeftIcon className="size-4 text-ink-400" />}
        <BillMark look={bill.look} size="sm" />
        <span className="min-w-0 truncate">
          <span className="sr-only">Go to </span>
          <BillName label={bill.label} locale={locale} />
        </span>
        {side === 'next' && <ChevronRightIcon className="size-4 text-ink-400" />}
      </button>
    ) : (
      <span className="max-sm:hidden" />
    );

  return (
    <>
      {tip && (
        <p className="flex items-center gap-2.5 rounded-2xl bg-white py-1 pl-3.5 pr-1 text-[13px] text-ink-600 ring-1 ring-inset ring-ink-200">
          <ArrowsLeftRightIcon className="size-[18px] text-ink-500" />
          <span className="flex-1">Swipe a bill sideways to move to the next one.</span>
          <button
            type="button"
            onClick={swipeTipDone}
            aria-label="Hide this tip"
            className="grid size-10 shrink-0 place-items-center rounded-full text-ink-400 transition hover:bg-ink-50 hover:text-ink-700"
          >
            <CloseIcon className="size-4" />
          </button>
        </p>
      )}
      <div ref={swipe.area} className={className}>
        {children}
      </div>
      {buttons && (previous || next) && (
        <nav aria-label="Other bills" className="grid gap-2 sm:grid-cols-2">
          {button('previous', previous)}
          {button('next', next)}
        </nav>
      )}
      {cue('previous', previous)}
      {cue('next', next)}
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  );
}
