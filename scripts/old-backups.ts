/** Which backup folders on Drive have had their day. */

import { readFileSync } from 'node:fs';
import { backupFolderName, backupsToRemove } from '../src/backup/household';

const names = readFileSync(0, 'utf8')
  .split('\n')
  .map((line) => line.trim().replace(/\/$/, ''))
  .filter(Boolean);

for (const name of backupsToRemove(names, backupFolderName(new Date()))) console.log(name);
