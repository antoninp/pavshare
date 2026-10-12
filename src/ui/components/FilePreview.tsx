/** Looking at a kept file without leaving the app. */

import { useEffect, useRef, useState, type RefObject } from 'react';
import { closesOnRelease, scrimOpacity, startsDragToClose } from '../../domain/dragToClose';
import type { Attachment } from '../../domain/types';
import type { Backend } from '../../storage/backend';
import { humanSize } from '../../storage/fileChunks';
import { useBackToClose } from '../history';
import PdfPages from './PdfPages';
import { Banner, Button, DownloadIcon } from './primitives';

export function useFileBytes(backend: Backend, fileId: string, enabled = true) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let objectUrl: string | undefined;

    void backend
      .readAttachment(fileId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setBlob(blob);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError((err as Error)?.message ?? 'Could not fetch that file.');
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [backend, fileId, enabled]);

  return { url, blob, error };
}

const SETTLE = '220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
const LEAVE = '180ms ease-in';

function useSwipeDownToClose(
  panel: RefObject<HTMLDivElement | null>,
  scrim: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const phone = window.matchMedia('(max-width: 639.98px)');
    let drag: {
      startX: number;
      startY: number;
      lastY: number;
      lastTime: number;
      speed: number;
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
      if (!touch || !phone.matches || event.touches.length !== 1) return;
      if ((event.target as Element).closest('button, a')) return;
      drag = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastY: touch.clientY,
        lastTime: event.timeStamp,
        speed: 0,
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
      if (event.type === 'touchend' && closesOnRelease(offset, state.speed)) {
        place('translateY(100%)', 0, LEAVE);
        setTimeout(() => close.current(), 170);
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
  }, [panel, scrim, scroller]);
}

export default function FilePreview({
  backend,
  file,
  onClose,
}: {
  backend: Backend;
  file: Attachment;
  onClose: () => void;
}) {
  const { url, blob, error } = useFileBytes(backend, file.id);

  useBackToClose(onClose);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useSwipeDownToClose(panel, scrim, scroller, onClose);

  const isImage = file.contentType.startsWith('image/');
  const isPdf = file.contentType === 'application/pdf';

  return (
    <div
      className="fixed inset-0 z-50 flex pt-[calc(var(--sat)+0.75rem)] sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div ref={scrim} aria-hidden className="absolute inset-0 animate-fade-in bg-scrim/80" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={file.name}
        className="relative mx-auto flex h-full w-full max-w-3xl animate-sheet-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:animate-sheet-in sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-ink-300 sm:hidden" />
        <header className="flex items-center justify-between gap-3 border-b border-ink-100 px-4 pb-3 pt-2 sm:pt-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink-900">{file.name}</p>
            <p className="text-xs text-ink-500">{humanSize(file.sizeBytes)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {url && (
              <a
                href={url}
                download={file.name}
                aria-label={`Download ${file.name}`}
                title="Download"
                className="inline-flex size-9 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
              >
                <DownloadIcon />
              </a>
            )}
            <Button onClick={onClose}>Close</Button>
          </div>
        </header>

        <div
          ref={scroller}
          className={`min-h-0 flex-1 overflow-auto overscroll-contain bg-ink-50 p-3 ${
            isPdf && !error ? '' : 'flex items-center justify-center'
          }`}
          style={{ paddingBottom: 'calc(var(--sab) + 0.75rem)' }}
        >
          {error ? (
            <Banner tone="error">{error}</Banner>
          ) : !url || !blob ? (
            <p className="text-sm text-ink-500">Fetching…</p>
          ) : isImage ? (
            <img
              src={url}
              alt={file.name}
              className="max-h-full max-w-full rounded-lg object-contain"
            />
          ) : isPdf ? (
            <PdfPages blob={blob} title={file.name} />
          ) : (
            <p className="max-w-sm text-center text-sm text-ink-600">
              This kind of file cannot be shown here. Use the download button above to open it.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
