/** Looking at a kept file without leaving the app. */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Attachment } from '../../domain/types';
import type { Backend } from '../../storage/backend';
import { createAttachmentUrls, type AttachmentUrls, type Fetched } from '../../storage/attachmentUrls';
import { humanSize } from '../../storage/fileChunks';
import { useBackAndEscapeToClose } from '../history';
import { usePullDownToClose } from '../pullDown';
import PdfPages from './PdfPages';
import { Banner, Button, DownloadIcon } from './primitives';

const keptPictures = new WeakMap<Backend, AttachmentUrls>();
function picturesOf(backend: Backend): AttachmentUrls {
  let pictures = keptPictures.get(backend);
  if (!pictures) {
    pictures = createAttachmentUrls((id) => backend.readAttachment(id));
    keptPictures.set(backend, pictures);
  }
  return pictures;
}

export function useFileBytes(backend: Backend, fileId: string, enabled = true) {
  const pictures = picturesOf(backend);
  const kept = pictures.peek(fileId);
  const [got, setGot] = useState<{ fileId: string; fetched?: Fetched; error?: string } | null>(null);
  const mine = got?.fileId === fileId ? got : null;
  const fetched = mine?.fetched ?? kept;
  const wanted = enabled || kept !== undefined;

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    pictures.acquire(fileId).then(
      (result) => {
        if (!cancelled) setGot({ fileId, fetched: result });
      },
      (err: unknown) => {
        if (!cancelled) setGot({ fileId, error: (err as Error)?.message ?? 'Could not fetch that file.' });
      },
    );
    return () => {
      cancelled = true;
      pictures.release(fileId);
    };
  }, [pictures, fileId, wanted]);

  return { url: fetched?.url ?? null, blob: fetched?.blob ?? null, error: mine?.error ?? null };
}

export default function FilePreview({
  backend,
  file,
  footer,
  onClose,
}: {
  backend: Backend;
  file: Attachment;
  footer?: ReactNode;
  onClose: () => void;
}) {
  const { url, blob, error } = useFileBytes(backend, file.id);

  useBackAndEscapeToClose(onClose);

  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  usePullDownToClose({ panel, scrim, scroller, onClose });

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
          style={{ paddingBottom: footer ? '0.75rem' : 'calc(var(--sab) + 0.75rem)' }}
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
        {footer && (
          <footer
            className="shrink-0 border-t border-ink-100 bg-white px-4 pt-3"
            style={{ paddingBottom: 'calc(var(--sab) + 0.75rem)' }}
          >
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
