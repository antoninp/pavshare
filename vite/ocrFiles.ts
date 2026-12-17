/** Serves the files Tesseract needs to read a screenshot from the app itself, instead of the jsDelivr CDN it reaches for by default. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

const require = createRequire(import.meta.url);

function packageOf(name: string): { dir: string; version: string } {
  const manifest = require.resolve(`${name}/package.json`);
  return { dir: dirname(manifest), version: (JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }).version };
}

const tesseract = packageOf('tesseract.js');
const core = packageOf('tesseract.js-core');
const english = packageOf('@tesseract.js-data/eng');

const workerDir = `assets/ocr/tesseract.js-${tesseract.version}`;
const coreDir = `assets/ocr/tesseract.js-core-${core.version}`;
const langDir = `assets/ocr/eng-${english.version}`;

const FILES: Record<string, string> = {
  [`${workerDir}/worker.min.js`]: join(tesseract.dir, 'dist/worker.min.js'),
  [`${coreDir}/tesseract-core-simd-lstm.wasm.js`]: join(core.dir, 'tesseract-core-simd-lstm.wasm.js'),
  [`${coreDir}/tesseract-core-lstm.wasm.js`]: join(core.dir, 'tesseract-core-lstm.wasm.js'),
  [`${langDir}/eng.traineddata.gz`]: join(english.dir, '4.0.0_best_int/eng.traineddata.gz'),
};

const VIRTUAL = 'virtual:ocr-files';

export default function ocrFiles(): Plugin {
  let base = '/';
  return {
    name: 'ocr-files',
    configResolved(config) {
      base = config.base;
    },
    resolveId(id) {
      return id === VIRTUAL ? `\0${VIRTUAL}` : undefined;
    },
    load(id) {
      if (id !== `\0${VIRTUAL}`) return undefined;
      return [
        `export const workerPath = ${JSON.stringify(`${base}${workerDir}/worker.min.js`)};`,
        `export const corePath = ${JSON.stringify(`${base}${coreDir}`)};`,
        `export const langPath = ${JSON.stringify(`${base}${langDir}`)};`,
      ].join('\n');
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]?.slice(base.length);
        const file = path ? FILES[path] : undefined;
        if (!file) return next();
        res.setHeader('Content-Type', file.endsWith('.gz') ? 'application/gzip' : 'text/javascript');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [fileName, file] of Object.entries(FILES)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(file) });
      }
    },
  };
}
