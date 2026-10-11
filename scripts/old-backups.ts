/** Which backups on Drive have had their day. */

import { readFileSync } from 'node:fs';
import { backupDate, backupsToRemove } from '../src/backup/household';

const names = readFileSync(0, 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);

for (const name of backupsToRemove(names, backupDate(new Date()))) console.log(name);
