/** Swiping sideways between bills on a phone, on Collect and on a bill in full. */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cueShown, followFinger, startsSwipe, swipeResult } from '../domain/swipeBetween';

const LEAVE = '160ms cubic-bezier(0.4, 0, 1, 1)';
const ARRIVE = '240ms cubic-bezier(0.2, 0.8, 0.2, 1)';
const ARRIVE_FROM = 0.3;
const CUE_TRAVEL = 12;

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function scrollsSideways(target: Element, area: Element): boolean {
  for (let element: Element | null = target; element && element !== area; element = element.parentElement) {
    if (element.scrollWidth > element.clientWidth + 1) {
      const overflow = getComputedStyle(element).overflowX;
      if (overflow === 'auto' || overflow === 'scroll') return true;
    }
  }
  return false;
}

function bringTopIntoView(area: HTMLElement) {
  const margin = parseFloat(getComputedStyle(area).scrollMarginTop) || 0;
  const top = area.getBoundingClientRect().top;
  if (top < margin) window.scrollBy(0, top - margin);
}

export interface SwipeRefs {
  area: (element: HTMLElement | null) => void;
  previousCue: (element: HTMLElement | null) => void;
  nextCue: (element: HTMLElement | null) => void;
  peek: () => void;
  go: (direction: 'previous' | 'next') => void;
}

export function useSwipeBetween({
  current,
  previous,
  next,
  onGo,
  onSwiped,
}: {
  current: string;
  previous: string | null;
  next: string | null;
  onGo: (id: string) => void;
  onSwiped?: () => void;
}): SwipeRefs {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const cues = useRef<{ previous: HTMLElement | null; next: HTMLElement | null }>({ previous: null, next: null });
  const latest = useRef({ previous, next, onGo, onSwiped });
  latest.current = { previous, next, onGo, onSwiped };
  const arriving = useRef<-1 | 1 | null>(null);

  const showCue = useCallback((side: 'previous' | 'next' | null, amount: number, ready: boolean, transition?: string) => {
    for (const which of ['previous', 'next'] as const) {
      const cue = cues.current[which];
      if (!cue) continue;
      const shown = which === side ? amount : 0;
      const from = which === 'previous' ? -1 : 1;
      cue.style.transition = transition ? `opacity ${transition}, transform ${transition}` : 'none';
      cue.style.opacity = String(shown);
      cue.style.transform = `translate(${from * CUE_TRAVEL * (1 - shown)}px, -50%)`;
      if (which === side) cue.toggleAttribute('data-ready', ready);
    }
  }, []);

  const resetCues = useCallback(() => {
    for (const cue of [cues.current.previous, cues.current.next]) {
      if (cue && getComputedStyle(cue).opacity === '0') cue.removeAttribute('data-ready');
    }
  }, []);

  useLayoutEffect(() => {
    const from = arriving.current;
    arriving.current = null;
    if (!element || from === null) return;
    element.style.transition = 'none';
    element.style.transform = `translateX(${from * ARRIVE_FROM * element.offsetWidth}px)`;
    element.style.opacity = '0';
    void element.offsetWidth;
    element.style.transition = `transform ${ARRIVE}, opacity ${ARRIVE}`;
    element.style.transform = '';
    element.style.opacity = '';
  }, [element, current]);

  const place = useCallback(
    (offset: number, transition?: string) => {
      if (!element) return;
      element.style.transition = transition ? `transform ${transition}, opacity ${transition}` : 'none';
      element.style.transform = offset ? `translateX(${offset}px)` : '';
    },
    [element],
  );

  const peek = useCallback(() => {
    if (!element || window.matchMedia(REDUCED_MOTION).matches) return;
    const side = latest.current.next ? 'next' : latest.current.previous ? 'previous' : null;
    if (!side) return;
    const offset = side === 'next' ? -36 : 36;
    place(offset, '320ms cubic-bezier(0.2, 0.8, 0.2, 1)');
    showCue(side, 0.9, false, '320ms cubic-bezier(0.2, 0.8, 0.2, 1)');
    setTimeout(() => {
      place(0, '360ms cubic-bezier(0.4, 0, 0.2, 1)');
      showCue(null, 0, false, '360ms cubic-bezier(0.4, 0, 0.2, 1)');
    }, 700);
  }, [element, place, showCue]);

  const go = useCallback(
    (direction: 'previous' | 'next') => {
      if (!element) return;
      const id = latest.current[direction];
      if (!id) {
        place(0, ARRIVE);
        showCue(null, 0, false, ARRIVE);
        return;
      }
      const reduced = window.matchMedia(REDUCED_MOTION).matches;
      const from = direction === 'next' ? 1 : -1;
      const show = () => {
        bringTopIntoView(element);
        arriving.current = reduced ? null : from;
        latest.current.onGo(id);
        setTimeout(() => {
          if (arriving.current !== null) {
            arriving.current = null;
            place(0);
            element.style.opacity = '';
          }
        }, 400);
      };
      showCue(null, 0, false, LEAVE);
      if (reduced) {
        place(0);
        show();
        return;
      }
      place(-from * element.offsetWidth, LEAVE);
      element.style.opacity = '0';
      setTimeout(show, 150);
    },
    [element, place, showCue],
  );

  useEffect(() => {
    if (!element) return;
    let swipe: {
      startX: number;
      startY: number;
      lastX: number;
      lastTime: number;
      speed: number;
      following: boolean;
    } | null = null;

    const settle = () => {
      place(0, ARRIVE);
      showCue(null, 0, false, ARRIVE);
    };

    const onStart = (event: TouchEvent) => {
      if (swipe?.following) settle();
      swipe = null;
      resetCues();
      const touch = event.touches[0];
      if (!touch || event.touches.length !== 1) return;
      const target = event.target as Element;
      if (target.closest('input, select, textarea, [contenteditable]')) return;
      if (scrollsSideways(target, element)) return;
      swipe = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastTime: event.timeStamp,
        speed: 0,
        following: false,
      };
    };

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!swipe || !touch) return;
      const dx = touch.clientX - swipe.startX;
      if (!swipe.following) {
        const decision = startsSwipe({
          dx,
          dy: touch.clientY - swipe.startY,
          fingers: event.touches.length,
          zoomed: (window.visualViewport?.scale ?? 1) > 1.01,
          startX: swipe.startX,
          width: window.innerWidth,
        });
        if (decision === null) return;
        if (!decision || !event.cancelable) {
          swipe = null;
          return;
        }
        swipe.following = true;
      }
      event.preventDefault();
      const elapsed = Math.max(1, event.timeStamp - swipe.lastTime);
      swipe.speed = (touch.clientX - swipe.lastX) / elapsed;
      swipe.lastX = touch.clientX;
      swipe.lastTime = event.timeStamp;
      const { previous: before, next: after } = latest.current;
      place(followFinger(dx, !!before, !!after));
      const side = dx < 0 ? (after ? 'next' : null) : before ? 'previous' : null;
      const width = element.offsetWidth;
      showCue(side, cueShown(dx, width), swipeResult(dx, 0, width, !!before, !!after) !== null);
    };

    const onEnd = (event: TouchEvent) => {
      const state = swipe;
      const touch = event.changedTouches[0];
      swipe = null;
      if (!state?.following) return;
      const { previous: before, next: after } = latest.current;
      const result =
        event.type === 'touchend' && touch
          ? swipeResult(touch.clientX - state.startX, state.speed, element.offsetWidth, !!before, !!after)
          : null;
      if (result) {
        latest.current.onSwiped?.();
        go(result);
      } else {
        settle();
      }
    };

    element.addEventListener('touchstart', onStart, { passive: true });
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
    };
  }, [element, place, showCue, resetCues, go]);

  const previousCue = useCallback((cue: HTMLElement | null) => void (cues.current.previous = cue), []);
  const nextCue = useCallback((cue: HTMLElement | null) => void (cues.current.next = cue), []);
  return { area: setElement, previousCue, nextCue, peek, go };
}
