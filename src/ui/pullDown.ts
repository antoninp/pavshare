/** Pulling a sheet down to close it on a phone. */

import { useEffect, useRef, type RefObject } from 'react';
import { closesOnRelease, scrimOpacity, startsDragToClose } from '../domain/dragToClose';

const SETTLE = '220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
const LEAVE = '180ms ease-in';

const PHONE = '(max-width: 639.98px)';

const TYPING_FIELDS =
  'textarea, [contenteditable], input:not([type=file], [type=checkbox], [type=radio], [type=hidden], [type=button], [type=submit], [type=reset])';

export function holdsTyping(sheet: Element): boolean {
  return sheet.querySelector(TYPING_FIELDS) !== null;
}

export function usePullDownToClose({
  panel,
  scrim,
  scroller,
  handle,
  onClose,
}: {
  panel: RefObject<HTMLElement | null>;
  scrim: RefObject<HTMLElement | null>;
  scroller: RefObject<HTMLElement | null>;
  handle?: RefObject<HTMLElement | null>;
  onClose: (() => void) | undefined;
}) {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const phone = window.matchMedia(PHONE);
    let drag: {
      startX: number;
      startY: number;
      lastY: number;
      lastTime: number;
      speed: number;
      onHandle: boolean;
      holdsTyping: boolean;
      following: boolean;
    } | null = null;

    const place = (transform: string, opacity: number, transition?: string) => {
      element.style.transition = transition ? `transform ${transition}` : 'none';
      element.style.transform = transform;
      if (scrim.current) {
        scrim.current.style.transition = transition ? `opacity ${transition}` : 'none';
        scrim.current.style.opacity = String(opacity);
      }
    };
    const settle = () => place('', 1, SETTLE);

    const onStart = (event: TouchEvent) => {
      if (drag?.following) settle();
      drag = null;
      const touch = event.touches[0];
      if (!touch || !close.current || !phone.matches || event.touches.length !== 1) return;
      const target = event.target as Element;
      if (target.closest('input, select, textarea, [contenteditable]')) return;
      drag = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastY: touch.clientY,
        lastTime: event.timeStamp,
        speed: 0,
        onHandle: !!handle?.current?.contains(target),
        holdsTyping: holdsTyping(element),
        following: false,
      };
    };

    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!drag || !touch) return;
      const dy = touch.clientY - drag.startY;
      if (!drag.following) {
        const content = scroller.current;
        const decision = startsDragToClose({
          dx: touch.clientX - drag.startX,
          dy,
          fingers: event.touches.length,
          scrollTop: content?.contains(event.target as Node) ? content.scrollTop : 0,
          zoomed: (window.visualViewport?.scale ?? 1) > 1.01,
          onHandle: drag.onHandle,
          holdsTyping: drag.holdsTyping,
        });
        if (decision === null) return;
        if (!decision || !event.cancelable) {
          drag = null;
          return;
        }
        drag.following = true;
      }
      event.preventDefault();
      const elapsed = Math.max(1, event.timeStamp - drag.lastTime);
      drag.speed = (touch.clientY - drag.lastY) / elapsed;
      drag.lastY = touch.clientY;
      drag.lastTime = event.timeStamp;
      const offset = Math.max(0, dy);
      place(`translateY(${offset}px)`, scrimOpacity(offset, element.offsetHeight));
    };

    const onEnd = (event: TouchEvent) => {
      const state = drag;
      const touch = event.changedTouches[0];
      drag = null;
      if (!state?.following) return;
      const offset = touch ? Math.max(0, touch.clientY - state.startY) : 0;
      if (event.type === 'touchend' && close.current && closesOnRelease(offset, state.speed)) {
        place('translateY(100%)', 0, LEAVE);
        setTimeout(() => close.current?.(), 170);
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
  }, [panel, scrim, scroller, handle]);
}
