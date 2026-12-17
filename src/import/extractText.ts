/** Getting text out of a bill, entirely in the browser. */

import * as ocr from 'virtual:ocr-files';
import { prepareForOcr } from './prepareImage';

export type ExtractSource = 'pdf' | 'image';

export interface ExtractedText {
  text: string;
  source: ExtractSource;
  pages: number;
}

export interface ExtractOptions {
  kind?: 'bill' | 'receipt';
}

const RECEIPT_WIDTH = 900;

export function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export function isImage(file: File): boolean {
  return file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(file.name);
}

export async function extractText(
  file: File,
  onProgress?: (message: string, ratio?: number) => void,
  options: ExtractOptions = {},
): Promise<ExtractedText> {
  if (isPdf(file)) return extractFromPdf(file, onProgress);
  if (isImage(file)) return extractFromImage(file, onProgress, options);
  throw new Error(`${file.name} is not a PDF or an image.`);
}

async function extractFromPdf(
  file: File,
  onProgress?: (message: string, ratio?: number) => void,
): Promise<ExtractedText> {
  onProgress?.('Reading the PDF…');
  const doc = await openPdf(await file.arrayBuffer());

  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    onProgress?.(`Reading page ${i} of ${doc.numPages}…`, i / doc.numPages);
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(itemsToLines(content.items as TextItemLike[]));
  }
  await doc.destroy();

  return { text: pages.join('\n'), source: 'pdf', pages: doc.numPages };
}

export async function openPdf(data: ArrayBuffer) {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
}

interface TextItemLike {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
}

function itemsToLines(items: TextItemLike[]): string {
  const lines: string[] = [];
  let currentY: number | null = null;
  let current = '';

  for (const item of items) {
    const str = item.str ?? '';
    const y = item.transform?.[5];
    if (y == null) {
      current += str;
      continue;
    }
    if (currentY !== null && Math.abs(y - currentY) > 3) {
      lines.push(current.trim());
      current = '';
    }
    currentY = y;
    current += str + (item.hasEOL ? '' : ' ');
  }
  if (current.trim()) lines.push(current.trim());
  return lines.join('\n');
}

async function extractFromImage(
  file: File,
  onProgress?: (message: string, ratio?: number) => void,
  options: ExtractOptions = {},
): Promise<ExtractedText> {
  onProgress?.('Starting text recognition…');
  let Tesseract: typeof import('tesseract.js');
  try {
    Tesseract = await import('tesseract.js');
  } catch {
    throw new Error(
      'Could not load the text recogniser for screenshots. Import the PDF instead, or type the amounts in by hand.',
    );
  }

  onProgress?.('Preparing the screenshot…');
  const receipt = options.kind === 'receipt';
  const prepared = await prepareForOcr(file, receipt ? RECEIPT_WIDTH : undefined);

  const here = (path: string) => new URL(path, window.location.href).href;
  const worker = await Tesseract.createWorker('eng', 1, {
    workerPath: here(ocr.workerPath),
    corePath: here(ocr.corePath),
    langPath: here(ocr.langPath),
    workerBlobURL: false,
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === 'recognizing text') {
        onProgress?.('Reading the screenshot…', m.progress ?? 0);
      } else if (m.status === 'loading language traineddata') {
        onProgress?.('Getting the text reader ready — only slow the first time…', m.progress ?? 0);
      }
    },
  });
  try {
    if (receipt) {
      await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.AUTO });
    }
    const result = await worker.recognize(prepared);
    return { text: result.data.text ?? '', source: 'image', pages: 1 };
  } finally {
    await worker.terminate();
  }
}
