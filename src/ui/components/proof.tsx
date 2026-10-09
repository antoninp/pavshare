/** Proof that money moved. */

import type { ReactNode } from 'react';
import type { Attachment } from '../../domain/types';
import { HouseIcon, ImageIcon } from './icons';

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
  onView,
}: {
  paid: boolean;
  text: ReactNode;
  receipt?: Attachment;
  onView: (file: Attachment) => void;
}) {
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        <HouseIcon className={`size-[18px] shrink-0 ${paid ? 'text-emerald-600' : 'text-ink-400'}`} />
        <span className="min-w-0">{text}</span>
      </span>
      {receipt && <ProofLabel />}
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
