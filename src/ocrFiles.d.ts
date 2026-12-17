/** Where the app serves Tesseract's files from (vite/ocrFiles.ts). */
declare module 'virtual:ocr-files' {
  export const workerPath: string;
  export const corePath: string;
  export const langPath: string;
}
