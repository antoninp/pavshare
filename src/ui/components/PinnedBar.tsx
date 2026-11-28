/** A page's own bar that stays in view under the top of the screen as the page scrolls. */

import type { ReactNode } from 'react';
import type { usePinnedBar } from '../pinned';

export default function PinnedBar({
  pinned,
  className = '',
  children,
}: {
  pinned: ReturnType<typeof usePinnedBar>;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      ref={pinned.ref}
      className={`sticky z-10 -mx-4 border-b bg-ground px-4 transition-[border-color,box-shadow] **:scroll-mt-0 sm:-mx-6 sm:px-6 ${
        pinned.floating ? 'border-ink-200 shadow-[0_8px_12px_-10px_rgba(30,34,45,0.45)]' : 'border-transparent'
      } ${className}`}
      style={{ top: 'var(--pinned-top)' }}
    >
      {children}
    </div>
  );
}
