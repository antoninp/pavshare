/** What stays put at the top of the screen, measured. */

import { useCallback, useEffect, useRef, useState } from 'react';

export function heightInto(name: string) {
  return (element: HTMLElement | null) => {
    if (!element) return;
    const style = document.documentElement.style;
    const observer = new ResizeObserver(() => style.setProperty(name, `${element.offsetHeight}px`));
    observer.observe(element);
    return () => {
      observer.disconnect();
      style.removeProperty(name);
    };
  };
}

const measurePageBar = heightInto('--page-bar');

export function usePinnedBar() {
  const bar = useRef<HTMLElement | null>(null);
  const [floating, setFloating] = useState(false);

  const ref = useCallback((element: HTMLElement | null) => {
    bar.current = element;
    return measurePageBar(element);
  }, []);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const element = bar.current;
      if (!element) return;
      const top = parseFloat(getComputedStyle(element).top) || 0;
      setFloating(window.scrollY > 0 && element.getBoundingClientRect().top <= top + 0.5);
    };
    const later = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', later);
      window.removeEventListener('resize', later);
    };
  }, []);

  return { ref, floating, bar };
}
