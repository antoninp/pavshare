/** Telling the house outside the app. */

import { useState } from 'react';
import { Button } from './primitives';

export default function ShareButtons({ message }: { message: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-ink-900 ring-1 ring-inset ring-ink-200 transition hover:bg-ink-50 hover:ring-ink-300 active:scale-[0.98] sm:min-h-9"
      >
        Send on WhatsApp
      </a>
      {canShare ? (
        <Button onClick={() => void navigator.share({ text: message }).catch(() => undefined)}>
          Share…
        </Button>
      ) : (
        <Button
          onClick={() =>
            void navigator.clipboard
              ?.writeText(message)
              .then(() => setCopied(true))
              .catch(() => undefined)
          }
        >
          {copied ? 'Copied' : 'Copy message'}
        </Button>
      )}
    </div>
  );
}
