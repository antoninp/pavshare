/** Something on the page that a sideways swipe moves on from, to the bill before or after it. */

import type { ReactNode } from 'react';
import { useSwipeBetween } from '../swipeBetween';

export default function SwipeBetween({
  current,
  previous,
  next,
  onGo,
  className,
  children,
}: {
  current: string;
  previous: string | null;
  next: string | null;
  onGo: (id: string) => void;
  className?: string;
  children: ReactNode;
}) {
  const area = useSwipeBetween({ current, previous, next, onGo });
  return (
    <div ref={area} className={className}>
      {children}
    </div>
  );
}
