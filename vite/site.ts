/** A deployment's own files, kept outside the code: its Firebase settings, its pictures and its name, from the folder PAVSHARE_SITE names. */
import { cpSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

export function siteFolder(env: string | undefined = process.env.PAVSHARE_SITE): string | undefined {
  return env ? resolve(env) : undefined;
}

export function withName(html: string, manifest: { name?: string; short_name?: string }): string {
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  let out = html;
  if (manifest.name) out = out.replace(/<title>[^<]*<\/title>/, `<title>${escape(manifest.name)}</title>`);
  const short = manifest.short_name ?? manifest.name;
  if (short)
    out = out.replace(
      /(<meta name="apple-mobile-web-app-title" content=")[^"]*(")/,
      (_, before: string, after: string) => `${before}${escape(short)}${after}`,
    );
  return out;
}

export default function site(folder = siteFolder()): Plugin {
  const config = folder && join(folder, 'firebase.config.json');
  const pub = folder && join(folder, 'public');
  const manifest = pub && join(pub, 'site.webmanifest');
  let outDir = 'dist';
  return {
    name: 'site',
    config() {
      if (!folder) return undefined;
      if (!existsSync(folder)) throw new Error(`PAVSHARE_SITE names ${folder}, which does not exist.`);
      return config && existsSync(config)
        ? { resolve: { alias: [{ find: /^.*\/firebase\.config\.json$/, replacement: config }] } }
        : undefined;
    },
    configResolved(resolved) {
      outDir = resolve(resolved.root, resolved.build.outDir);
    },
    configureServer(server) {
      if (!pub || !existsSync(pub)) return;
      const dir = pub;
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
        const file = join(dir, path);
        if (!path.includes('..') && file.startsWith(dir) && existsSync(file) && statSync(file).isFile()) {
          res.end(readFileSync(file));
          return;
        }
        next();
      });
    },
    transformIndexHtml(html) {
      return manifest && existsSync(manifest) ? withName(html, JSON.parse(readFileSync(manifest, 'utf8'))) : html;
    },
    writeBundle() {
      if (pub && existsSync(pub)) cpSync(pub, outDir, { recursive: true });
    },
  };
}
