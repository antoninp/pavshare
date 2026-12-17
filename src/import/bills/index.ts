/** Every supplier the app can read, in the order they are asked. */

import type { BillReader } from './common';
import { mercury } from './mercury';
import { waterStatement } from './waterStatement';
import { watercare } from './watercare';

export const READERS: readonly BillReader[] = [
  mercury,
  watercare,
  waterStatement,
];
