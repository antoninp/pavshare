/** A dialog that rises from the bottom of a phone and sits in the middle of a wider screen. */

import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackAndEscapeToClose } from '../history';
import { holdsTyping, usePullDownToClose } from '../pullDown';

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

  useBackAndEscapeToClose(onClose);

  const close = useRef(onClose);
  close.current = onClose;
  const panel = useRef<HTMLElement | null>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  usePullDownToClose({ panel, scrim, scroller, handle, onClose });

  const pressedOutside = useRef(false);
  const tapOutside = (target: EventTarget) => {
    if (!pressedOutside.current || target !== scrim.current || !panel.current) return;
    if (!holdsTyping(panel.current)) close.current?.();
  };

  const className = `relative flex max-h-full w-full animate-sheet-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-[0_-8px_40px_rgba(22,27,32,0.18)] sm:animate-sheet-in sm:rounded-2xl ${WIDTHS[width]}`;
  const body = (
    <>
      <div ref={handle} className={`shrink-0 ${onClose ? 'touch-none sm:touch-auto' : ''}`}>
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 rounded-full bg-ink-300 sm:hidden" />
        <header className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 pb-3.5 pt-2.5 sm:pt-4">
          {header}
        </header>
      </div>
      <div
        ref={scroller}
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
      className="fixed inset-0 z-40 flex items-end justify-center pt-[calc(var(--sat)+0.75rem)] sm:items-center sm:p-4"
      onPointerDown={(event) => void (pressedOutside.current = event.target === scrim.current)}
      onClick={(event) => tapOutside(event.target)}
    >
      <div ref={scrim} aria-hidden className="absolute inset-0 animate-fade-in bg-scrim/55" />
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
