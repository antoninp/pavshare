/** The one-time tip that bills can be swiped. */

import { useEffect, useState } from 'react';

const KEY = 'billsplit.swipe-tip.v1';
const DONE = 'billsplit:swipe-tip-done';
const TOUCH = '(hover: none) and (pointer: coarse)';

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) === 'done';
  } catch {
    return false;
  }
}

export function swipeTipDone(): void {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
  }
  window.dispatchEvent(new Event(DONE));
}

export function useSwipeTip(): boolean {
  const [show, setShow] = useState(() => typeof window !== 'undefined' && window.matchMedia(TOUCH).matches && !seen());
  useEffect(() => {
    const hide = () => setShow(false);
    window.addEventListener(DONE, hide);
    return () => window.removeEventListener(DONE, hide);
  }, []);
  return show;
}
