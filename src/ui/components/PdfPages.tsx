/** Every page of a PDF, drawn one under the other. */

import { useEffect, useRef, useState } from 'react';
import { openPdf } from '../../import/extractText';

const MAX_CANVAS_WIDTH = 2400;

export default function PdfPages({ blob, title }: { blob: Blob; title: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<string | null>('Opening…');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = holder.current;
    if (!container) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;

    void (async () => {
      try {
        const doc = await openPdf(await blob.arrayBuffer());
        destroy = () => void doc.destroy();
        if (cancelled) return destroy();

        const cssWidth = container.clientWidth;
        const density = Math.min(window.devicePixelRatio || 1, 3);

        for (let number = 1; number <= doc.numPages; number++) {
          if (cancelled) return;
          if (doc.numPages > 1) setStatus(`Page ${number} of ${doc.numPages}…`);

          const page = await doc.getPage(number);
          const natural = page.getViewport({ scale: 1 });
          const pixelWidth = Math.min(cssWidth * density, MAX_CANVAS_WIDTH);
          const viewport = page.getViewport({ scale: pixelWidth / natural.width });

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = 'block h-auto w-full rounded-lg bg-white shadow-sm';
          canvas.setAttribute('aria-label', `${title}, page ${number}`);
          const context = canvas.getContext('2d');
          if (!context) throw new Error('This browser cannot draw the PDF.');

          await page.render({ canvasContext: context, viewport }).promise;
          if (cancelled) return;
          container.appendChild(canvas);
        }
        setStatus(null);
      } catch (err) {
        if (!cancelled) {
          setStatus(null);
          setError((err as Error)?.message ?? 'Could not show that PDF.');
        }
      }
    })();

    return () => {
      cancelled = true;
      container.replaceChildren();
      destroy?.();
    };
  }, [blob, title]);

  return (
    <div className="w-full">
      <div ref={holder} className="space-y-3" />
      {status && <p className="py-6 text-center text-sm text-ink-500">{status}</p>}
      {error && (
        <p className="py-6 text-center text-sm text-ink-600">
          {error} Use the download button above to open it instead.
        </p>
      )}
    </div>
  );
}
