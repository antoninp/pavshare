/** Handing a kept bill back to the person who wants it. */

import type { Attachment } from '../domain/types';
import type { Backend } from '../storage/backend';

export async function downloadAttachment(backend: Backend, attachment: Attachment): Promise<void> {
  const blob = await backend.readAttachment(attachment.id);
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = attachment.name;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
