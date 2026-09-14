/** A dialog that rises from the bottom of a phone and sits in the middle of a wider screen. */

import { useEffect, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const WIDTHS = {
  md: 'sm:max-w-md',
  '2xl': 'sm:max-w-2xl',
} as const;

export default function Sheet({
  header,
  footer,
  children,
  onSubmit,
  width = 'md',
}: {
  header: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  onSubmit?: (event: FormEvent) => void;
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

  const className = `flex max-h-full w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${WIDTHS[width]}`;
  const body = (
    <>
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5">
        {header}
      </header>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5"
        style={footer ? undefined : { paddingBottom: 'calc(var(--sab) + 1.25rem)' }}
      >
        {children}
      </div>
      {footer && (
        <footer
          className="shrink-0 border-t border-ink-100 px-5 pt-3"
          style={{ paddingBottom: 'calc(var(--sab) + 0.75rem)' }}
        >
          {footer}
        </footer>
      )}
    </>
  );

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink-900/40 pt-[calc(var(--sat)+0.75rem)] sm:items-center sm:p-4">
      {onSubmit ? (
        <form onSubmit={onSubmit} className={className}>
          {body}
        </form>
      ) : (
        <div className={className}>{body}</div>
      )}
    </div>,
    document.body,
  );
}

export const focusOnOpen =
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
