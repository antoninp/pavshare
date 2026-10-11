/** Nightly backup: everything in the live database, written to a folder. */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  backupFilePaths,
  documentsToHousehold,
  filesFromDocuments,
} from '../src/backup/household';
import { decodeBase64 } from '../src/storage/fileChunks';
import { snapshotJson } from '../src/storage/snapshot';
import { PROJECT, accessToken, call, readAllDocuments } from './lib/firestore';

interface Login {
  localId: string;
  email?: string;
  displayName?: string;
  emailVerified?: boolean;
  disabled?: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

async function readLogins(token: string): Promise<{ users: unknown[] }> {
  const logins: unknown[] = [];
  let nextPageToken: string | undefined;
  do {
    const query = new URLSearchParams({ maxResults: '500', ...(nextPageToken ? { nextPageToken } : {}) });
    const page = await call<{ users?: Login[]; nextPageToken?: string }>(
      token,
      `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:batchGet?${query}`,
    );
    for (const login of page.users ?? []) {
      logins.push({
        localId: login.localId,
        email: login.email,
        displayName: login.displayName,
        emailVerified: login.emailVerified,
        disabled: login.disabled,
        createdAt: login.createdAt,
        lastSignedInAt: login.lastLoginAt,
      });
    }
    nextPageToken = page.nextPageToken;
  } while (nextPageToken);
  return { users: logins };
}

const README = `Bill Split backup, taken {when}.

documents.json  Everything in the app's database, exactly as it was. Restoring
                writes this back: see "Backups" in the project's README.
data.json       The same household with its files, as one file. To look around
                in it safely, run \`npm run dev:sandbox\` and choose it as the copy.
files/          The bills, receipts and payment screenshots, a folder per bill.
logins.json     Who could sign in (email and name only, no passwords).
`;

async function main(): Promise<void> {
  const out = process.argv[2];
  if (!out) throw new Error('Say where to write the backup: npx vite-node scripts/backup.ts <folder>');
  mkdirSync(out, { recursive: true });

  const token = await accessToken();
  const documents = await readAllDocuments(token);
  const household = documentsToHousehold(documents);
  const { files, missing } = filesFromDocuments(documents, household.attachments);

  writeFileSync(join(out, 'documents.json'), JSON.stringify(documents, null, 2));
  writeFileSync(join(out, 'data.json'), snapshotJson(household, files));

  const paths = backupFilePaths(household);
  for (const [id, base64] of Object.entries(files)) {
    const path = join(out, 'files', paths[id]!);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, decodeBase64(base64));
  }

  writeFileSync(join(out, 'logins.json'), JSON.stringify(await readLogins(token), null, 2));
  writeFileSync(join(out, 'README.txt'), README.replace('{when}', new Date().toISOString()));

  console.log(
    `Backed up ${Object.keys(documents).length} documents: ${household.periods.length} bills, ` +
      `${household.payments.length} payments, ${Object.keys(files).length} files.`,
  );
  if (missing.length > 0) {
    throw new Error(`These files are incomplete in the database: ${missing.map((a) => a.name).join(', ')}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
