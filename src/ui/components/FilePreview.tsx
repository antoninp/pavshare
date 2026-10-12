/** Looking at a kept file without leaving the app. */

import { useEffect, useState } from 'react';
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

  const isImage = file.contentType.startsWith('image/');
  const isPdf = file.contentType === 'application/pdf';

  return (
    <div
      className="fixed inset-0 z-50 flex bg-scrim/80 sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="mx-auto flex h-full w-full max-w-3xl flex-col overflow-hidden bg-white shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-ink-100 px-4 py-3">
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
