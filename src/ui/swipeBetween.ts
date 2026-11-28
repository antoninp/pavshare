/** Swiping sideways between bills on a phone, on Collect and on a bill in full. */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { followFinger, startsSwipe, swipeResult } from '../domain/swipeBetween';

const LEAVE = '160ms cubic-bezier(0.4, 0, 1, 1)';
const ARRIVE = '240ms cubic-bezier(0.2, 0.8, 0.2, 1)';
const ARRIVE_FROM = 0.3;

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

export function useSwipeBetween({
  current,
  previous,
  next,
  onGo,
}: {
  current: string;
  previous: string | null;
  next: string | null;
  onGo: (id: string) => void;
}): (element: HTMLElement | null) => void {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const latest = useRef({ previous, next, onGo });
  latest.current = { previous, next, onGo };
  const arriving = useRef<-1 | 1 | null>(null);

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

  useEffect(() => {
    if (!element) return;
    const reducedMotion = window.matchMedia(REDUCED_MOTION);
    let swipe: {
      startX: number;
      startY: number;
      lastX: number;
      lastTime: number;
      speed: number;
      following: boolean;
    } | null = null;

    const place = (offset: number, transition?: string) => {
      element.style.transition = transition ? `transform ${transition}, opacity ${transition}` : 'none';
      element.style.transform = offset ? `translateX(${offset}px)` : '';
    };
    const settle = () => place(0, ARRIVE);

    const go = (direction: 'previous' | 'next') => {
      const id = latest.current[direction];
      if (!id) return settle();
      const from = direction === 'next' ? 1 : -1;
      const show = () => {
        arriving.current = reducedMotion.matches ? null : from;
        latest.current.onGo(id);
        setTimeout(() => {
          if (arriving.current !== null) {
            arriving.current = null;
            place(0);
            element.style.opacity = '';
          }
        }, 400);
      };
      if (reducedMotion.matches) {
        place(0);
        show();
        return;
      }
      place(-from * element.offsetWidth, LEAVE);
      element.style.opacity = '0';
      setTimeout(show, 150);
    };

    const onStart = (event: TouchEvent) => {
      if (swipe?.following) settle();
      swipe = null;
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
      if (result) go(result);
      else settle();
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
  }, [element]);

  return setElement;
}
