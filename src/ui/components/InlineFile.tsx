/** A kept file shown on the page itself rather than behind a button. */

import { useEffect, useRef, useState } from 'react';
import type { Attachment } from '../../domain/types';
import type { Backend } from '../../storage/backend';
import { humanSize } from '../../storage/fileChunks';
import { useFileBytes } from './FilePreview';
import PdfPages from './PdfPages';
import { Banner, DownloadIcon } from './primitives';

export default function InlineFile({ backend, file }: { backend: Backend; file: Attachment }) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = holder.current;
    if (!element || near) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: '100% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  const { url, blob, error } = useFileBytes(backend, file.id, near);
  const isImage = file.contentType.startsWith('image/');
  const isPdf = file.contentType === 'application/pdf';

  return (
    <div ref={holder}>
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink-900">{file.name}</p>
          <p className="text-xs text-ink-500">{humanSize(file.sizeBytes)}</p>
        </div>
        {url && (
          <a
            href={url}
            download={file.name}
            aria-label={`Download ${file.name}`}
            title="Download"
            className="-mr-2 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
          >
            <DownloadIcon />
          </a>
        )}
      </div>
      <div className="bg-ink-50 p-3">
        <div className="mx-auto max-w-2xl">
          {error ? (
            <Banner tone="error">{error}</Banner>
          ) : !url || !blob ? (
            <p className="py-16 text-center text-sm text-ink-500">Fetching…</p>
          ) : isImage ? (
            <img src={url} alt={file.name} className="mx-auto block h-auto max-w-full rounded-lg" />
          ) : isPdf ? (
            <PdfPages blob={blob} title={file.name} />
          ) : (
            <p className="py-6 text-center text-sm text-ink-600">
              This kind of file cannot be shown here. Use the download button above to open it.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
