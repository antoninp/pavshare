/** The phone's Back button, made to work like an app's. */

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { parseRoute, routeHash, type Route } from '../domain/route';

interface Step {
  app: true;
  opened?: boolean;
  sheet?: number;
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', notify);
  window.addEventListener('hashchange', notify);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const currentStep = (): Partial<Step> | null => window.history.state as Partial<Step> | null;

const openSheets = new Set<number>();
let nextSheet = 1;

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseRoute(hash), [hash]);
}

function go(route: Route, how: 'push' | 'replace', step: Step): void {
  const mode = how === 'push' && currentStep()?.sheet ? 'replace' : how;
  if (mode === 'push') window.history.pushState(step, '', routeHash(route));
  else window.history.replaceState(step, '', routeHash(route));
  notify();
}

export function switchTo(route: Route): void {
  go(route, 'replace', { app: true });
}

export function openInTab(route: Route): void {
  go(route, 'push', { app: true, opened: true });
  window.scrollTo(0, 0);
}

export function replaceInTab(route: Route): void {
  go(route, 'replace', { app: true, opened: currentStep()?.opened });
}

export function closeInTab(to: Route): void {
  if (currentStep()?.opened) window.history.back();
  else switchTo(to);
}

export function useBackAndEscapeToClose(onClose: (() => void) | undefined): void {
  const latest = useRef(onClose);
  latest.current = onClose;

  useEffect(() => {
    if (!latest.current) return;
    const id = nextSheet++;
    const top = currentStep();
    const step: Step = { ...(top ?? {}), app: true, sheet: id };
    if (top?.sheet && !openSheets.has(top.sheet)) window.history.replaceState(step, '');
    else window.history.pushState(step, '');
    openSheets.add(id);

    const onBack = () => {
      if (currentStep()?.sheet !== id) latest.current?.();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !latest.current || id !== Math.max(...openSheets)) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener('popstate', onBack);
    document.addEventListener('keydown', onKey);
    return () => {
      openSheets.delete(id);
      window.removeEventListener('popstate', onBack);
      document.removeEventListener('keydown', onKey);
      setTimeout(() => {
        if (currentStep()?.sheet === id) window.history.back();
      }, 0);
    };
  }, []);
}
