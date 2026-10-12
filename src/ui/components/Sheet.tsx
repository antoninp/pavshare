/** A dialog that rises from the bottom of a phone and sits in the middle of a wider screen. */

import { useEffect, useRef, type FormEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { closesOnRelease } from '../../domain/dragToClose';
import { useBackToClose } from '../history';

const WIDTHS = {
  md: 'sm:max-w-md',
  '2xl': 'sm:max-w-2xl',
} as const;

export default function Sheet({
  header,
  footer,
  children,
  onSubmit,
  onClose,
  width = 'md',
}: {
  header: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  onSubmit?: (event: FormEvent) => void;
  onClose?: () => void;
  width?: keyof typeof WIDTHS;
}) {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  useBackToClose(onClose);

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && close.current) {
        event.preventDefault();
        close.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const panel = useRef<HTMLElement | null>(null);
  const drag = useRef<{ startY: number; lastY: number; lastTime: number; speed: number } | null>(null);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!close.current || !panel.current) return;
    if (!window.matchMedia('(max-width: 639.98px)').matches) return;
    if ((event.target as HTMLElement).closest('button, a, input, select, textarea, label')) return;
    drag.current = { startY: event.clientY, lastY: event.clientY, lastTime: event.timeStamp, speed: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    panel.current.style.transition = 'none';
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || !panel.current) return;
    const elapsed = Math.max(1, event.timeStamp - state.lastTime);
    state.speed = (event.clientY - state.lastY) / elapsed;
    state.lastY = event.clientY;
    state.lastTime = event.timeStamp;
    const offset = Math.max(0, event.clientY - state.startY);
    panel.current.style.transform = `translateY(${offset}px)`;
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    const element = panel.current;
    drag.current = null;
    if (!state || !element) return;
    const offset = Math.max(0, event.clientY - state.startY);
    if (closesOnRelease(offset, state.speed)) {
      element.style.transition = 'transform 180ms ease-in';
      element.style.transform = 'translateY(100%)';
      setTimeout(() => close.current?.(), 170);
    } else {
      element.style.transition = 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
      element.style.transform = '';
    }
  };

  const className = `relative flex max-h-full w-full animate-sheet-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-[0_-8px_40px_rgba(22,27,32,0.18)] sm:animate-sheet-in sm:rounded-2xl ${WIDTHS[width]}`;
  const body = (
    <>
      <div
        className={`shrink-0 ${onClose ? 'touch-none sm:touch-auto' : ''}`}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 rounded-full bg-ink-300 sm:hidden" />
        <header className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 pb-3.5 pt-2.5 sm:pt-4">
          {header}
        </header>
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5"
        style={footer ? undefined : { paddingBottom: 'calc(var(--sab) + 1.25rem)' }}
      >
        {children}
      </div>
      {footer && (
        <footer
          className="shrink-0 border-t border-ink-100 bg-white px-5 pt-3"
          style={{ paddingBottom: 'calc(var(--sab) + 0.75rem)' }}
        >
          {footer}
        </footer>
      )}
    </>
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-40 flex animate-fade-in items-end justify-center bg-scrim/55 pt-[calc(var(--sat)+0.75rem)] sm:items-center sm:p-4"
    >
      {onSubmit ? (
        <form ref={(element) => void (panel.current = element)} onSubmit={onSubmit} className={className}>
          {body}
        </form>
      ) : (
        <div ref={(element) => void (panel.current = element)} className={className}>
          {body}
        </div>
      )}
    </div>,
    document.body,
  );
}

export const focusOnOpen =
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
