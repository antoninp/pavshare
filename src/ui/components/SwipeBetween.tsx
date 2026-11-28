/** A bill that a sideways swipe moves on from, to the one before or after it. */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BillLook } from '../../domain/billKinds';
import { usePinnedBar } from '../pinned';
import { useSwipeBetween } from '../swipeBetween';
import { swipeTipDone, useSwipeTip } from '../swipeTip';
import { ArrowsLeftRightIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from './icons';
import PinnedBar from './PinnedBar';
import { BillName, IconButton } from './primitives';
import { BillMark } from './utilityColors';

function keysTakenBy(target: EventTarget | null): boolean {
  if (document.querySelector('[role=dialog]')) return true;
  if (!(target instanceof Element)) return false;
  if (target.closest('input, select, textarea, [contenteditable], [role=radiogroup], [role=slider], [role=tablist]')) {
    return true;
  }
  for (let element: Element | null = target; element; element = element.parentElement) {
    if (element.scrollWidth > element.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(element).overflowX)) {
      return true;
    }
  }
  return false;
}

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
  header,
  place,
  className,
  children,
}: {
  current: string;
  currentLabel: string;
  previous: SwipeNeighbour | null;
  next: SwipeNeighbour | null;
  onGo: (id: string) => void;
  locale: string;
  header?: ReactNode;
  place?: string;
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
  const pinned = usePinnedBar();

  const go = swipe.go;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const direction = event.key === 'ArrowLeft' ? 'previous' : event.key === 'ArrowRight' ? 'next' : null;
      if (!direction || keysTakenBy(event.target)) return;
      event.preventDefault();
      go(direction);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const pagerButtons = useRef<{ previous: HTMLButtonElement | null; next: HTMLButtonElement | null }>({
    previous: null,
    next: null,
  });
  useEffect(() => {
    const { previous: before, next: after } = pagerButtons.current;
    if (document.activeElement !== document.body) return;
    if (!previous && before?.dataset.pressed) after?.focus();
    if (!next && after?.dataset.pressed) before?.focus();
    for (const button of [before, after]) delete button?.dataset.pressed;
  }, [previous, next]);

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
        className={`pointer-events-none fixed top-1/2 z-20 flex max-w-[65vw] items-center gap-1.5 rounded-full bg-white py-1.5 text-sm font-semibold text-ink-700 opacity-0 shadow-[0_6px_20px_rgba(22,27,32,0.18)] ring-1 ring-ink-200 data-ready:bg-ink-900 data-ready:text-white data-ready:ring-ink-900 sm:hidden ${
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

  const pagerButton = (side: 'previous' | 'next', bill: SwipeNeighbour | null) => (
    <IconButton
      ref={(button: HTMLButtonElement | null) => void (pagerButtons.current[side] = button)}
      label={bill ? `${side === 'previous' ? 'Previous' : 'Next'} bill: ${bill.label}` : `No ${side} bill`}
      disabled={!bill}
      onClick={(event) => {
        event.currentTarget.dataset.pressed = 'true';
        go(side);
      }}
      className="disabled:pointer-events-none disabled:opacity-35"
    >
      {side === 'previous' ? <ChevronLeftIcon /> : <ChevronRightIcon />}
    </IconButton>
  );

  return (
    <>
      {header && (
        <PinnedBar pinned={pinned} className="-mt-2 flex items-center justify-between gap-2 py-1">
          {header}
          {(previous || next) && (
            <nav aria-label="Other bills" className="flex items-center gap-0.5">
              {place && <span className="mr-1.5 text-[13px] tabular text-ink-500">{place}</span>}
              {pagerButton('previous', previous)}
              {pagerButton('next', next)}
            </nav>
          )}
        </PinnedBar>
      )}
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
      {cue('previous', previous)}
      {cue('next', next)}
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  );
}
