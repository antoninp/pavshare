/** Put the live database back to how a backup found it. */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planRestore, type Documents } from '../src/backup/household';
import { PROJECT, accessToken, deleteDocument, readAllDocuments, writeDocument } from './lib/firestore';

function readBackup(source: string): Documents {
  let folder = source;
  if (source.toLowerCase().endsWith('.zip')) {
    folder = mkdtempSync(join(tmpdir(), 'bill-split-restore-'));
    try {
      execFileSync('tar', ['-xf', source, '-C', folder, 'documents.json'], { stdio: 'ignore' });
    } catch {
      execFileSync('unzip', ['-q', source, 'documents.json', '-d', folder], { stdio: 'ignore' });
    }
  }
  return JSON.parse(readFileSync(join(folder, 'documents.json'), 'utf8')) as Documents;
}

async function main(): Promise<void> {
  const folder = process.argv[2];
  const apply = process.argv.includes('--apply');
  if (!folder) throw new Error('Say which backup: npm run restore -- <backup zip> [--apply]');

  const backup = readBackup(folder);
  const token = await accessToken();
  const live = await readAllDocuments(token);
  const plan = planRestore(live, backup);

  const updated = plan.write.length - plan.created;
  console.log(`Live database (${PROJECT}) against the backup in ${folder}:`);
  console.log(`  ${plan.created} to add back, ${updated} to change back, ${plan.remove.length} to remove`);
  for (const path of plan.write) console.log(`  ${path in live ? 'change' : 'add   '} ${path}`);
  for (const path of plan.remove) console.log(`  remove ${path}`);

  if (plan.write.length === 0 && plan.remove.length === 0) {
    console.log('Nothing to do: the live data matches the backup.');
    return;
  }
  if (!apply) {
    console.log('Nothing was changed. Run again with --apply to make these changes.');
    return;
  }
  for (const path of plan.write) await writeDocument(token, path, backup[path]!);
  for (const path of plan.remove) await deleteDocument(token, path);
  console.log('Done. The live data now matches the backup.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
