/** Proof that money moved. */

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Attachment } from '../../domain/types';
import type { Backend } from '../../storage/backend';
import { useFileBytes } from './FilePreview';
import { DocumentIcon, HouseIcon, ImageIcon, PlusIcon } from './icons';

const THUMB = 'h-20 w-16 shrink-0 rounded-lg';
const SMALL_THUMB = 'h-16 w-12 shrink-0 rounded-lg';

export function ProofThumb({
  backend,
  file,
  small = false,
  onView,
}: {
  backend: Backend;
  file: Attachment;
  small?: boolean;
  onView?: (file: Attachment) => void;
}) {
  const holder = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const picture = file.contentType.startsWith('image/');
  const { url, error } = useFileBytes(backend, file.id, near && picture);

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
      { rootMargin: '50% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  const thumbnail =
    picture && url && !error ? (
      <img src={url} alt="" className="size-full object-cover object-top" />
    ) : picture ? (
      <ImageIcon className="size-6 text-ink-400" />
    ) : (
      <DocumentIcon className="size-6 text-ink-400" />
    );
  const frame = `${small ? SMALL_THUMB : THUMB} relative flex items-center justify-center overflow-hidden bg-ink-50 ring-1 ring-ink-200 transition`;

  if (!onView) {
    return (
      <span
        ref={holder as RefObject<HTMLSpanElement>}
        className={`${frame} group-hover:ring-ink-400 group-active:scale-[0.97]`}
      >
        {thumbnail}
      </span>
    );
  }
  return (
    <button
      ref={holder as RefObject<HTMLButtonElement>}
      type="button"
      onClick={() => onView(file)}
      aria-label="See the proof"
      title={file.name}
      className={`${frame} hover:ring-ink-400 active:scale-[0.97]`}
    >
      {thumbnail}
    </button>
  );
}

export function AddProofTile({ onFile }: { onFile: (file: File) => void }) {
  return (
    <label
      title="Keep a screenshot of this payment"
      className={`${THUMB} flex cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-ink-300 text-center text-[11px] font-medium leading-tight text-ink-500 transition hover:border-ink-400 hover:bg-ink-50 hover:text-ink-900`}
    >
      <PlusIcon className="size-5" />
      Add proof
      <input
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

const CHIP = 'inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800';

export function ProofLabel() {
  return (
    <span className={CHIP}>
      <ImageIcon className="size-3.5" />
      Proof
    </span>
  );
}

export function ProofButton({ file, onView }: { file: Attachment; onView: (file: Attachment) => void }) {
  return (
    <button
      type="button"
      title={file.name}
      onClick={() => onView(file)}
      className={`${CHIP} transition hover:bg-emerald-100`}
    >
      <ImageIcon className="size-3.5" />
      Proof
    </button>
  );
}

export function LandlordRow({
  paid,
  text,
  receipt,
  action,
  onView,
}: {
  paid: boolean;
  text: ReactNode;
  receipt?: Attachment;
  action?: ReactNode;
  onView: (file: Attachment) => void;
}) {
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        <HouseIcon className={`size-[18px] shrink-0 ${paid ? 'text-emerald-600' : 'text-ink-400'}`} />
        <span className="min-w-0">{text}</span>
      </span>
      {receipt ? <ProofLabel /> : action && <span className="shrink-0">{action}</span>}
    </>
  );
  const className = 'flex w-full items-center justify-between gap-3 rounded-xl bg-ink-50 px-3.5 py-2.5 text-left text-sm';
  return receipt ? (
    <button
      type="button"
      onClick={() => onView(receipt)}
      className={`${className} transition hover:bg-ink-100`}
    >
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}
