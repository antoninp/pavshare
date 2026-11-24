/** Keeping the original bills, on the free plan. */

export const CHUNK_CHARS = 600_000;

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function decodeBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function splitChunks(base64: string): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += CHUNK_CHARS) {
    chunks.push(base64.slice(i, i + CHUNK_CHARS));
  }
  return chunks.length > 0 ? chunks : [''];
}

export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function billFileName(label: string, originalName: string, taken: string[] = []): string {
  const dot = originalName.lastIndexOf('.');
  const extension = dot > 0 ? originalName.slice(dot).toLowerCase() : '';
  const base = label.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim() || 'Bill';

  const used = new Set(taken.map((name) => name.toLowerCase()));
  let name = `${base}${extension}`;
  for (let n = 2; used.has(name.toLowerCase()); n++) {
    name = `${base} (${n})${extension}`;
  }
  return name;
}

export function checkSize(name: string, bytes: number): void {
  if (bytes > MAX_FILE_BYTES) {
    throw new Error(
      `${name} is ${humanSize(bytes)}. Files up to ${humanSize(MAX_FILE_BYTES)} can be kept — try a PDF, or a smaller screenshot.`,
    );
  }
}
