import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, buildSeedData } from '../../domain/seed';
import type { Attachment } from '../../domain/types';
import {
  backupFilePaths,
  backupDate,
  backupZipName,
  backupsToRemove,
  documentsToHousehold,
  filesFromDocuments,
  planRestore,
  type Documents,
} from '../household';
import { fromFirestoreFields, toFirestoreFields } from '../firestoreValues';

const file = (over: Partial<Attachment>): Attachment => ({
  id: 'file-1',
  periodId: 'p1',
  name: 'bill.pdf',
  contentType: 'application/pdf',
  sizeBytes: 3,
  chunks: 1,
  uploadedBy: 'u1',
  uploadedAt: '2026-08-01T00:00:00Z',
  ...over,
});

describe('Firestore values', () => {
  it('come back as the same JSON they went in as', () => {
    const fields = {
      label: 'Water August 2026',
      cents: 12345,
      rate: 0.5,
      paid: false,
      note: null,
      charges: [{ id: 'c1', splits: [1, 2] }],
      empty: [],
      nested: { deeper: { yes: true } },
    };
    expect(fromFirestoreFields(toFirestoreFields(fields))).toEqual(fields);
  });

  it('read an empty list Firestore sends without its values', () => {
    expect(fromFirestoreFields({ list: { arrayValue: {} }, map: { mapValue: {} } })).toEqual({
      list: [],
      map: {},
    });
  });
});

describe('documentsToHousehold', () => {
  it('reads the household as the app does', () => {
    const seed = buildSeedData();
    const documents: Documents = {
      'meta/settings': { landlordName: 'Example Property' },
      'meta/houses': { houses: seed.houses },
      'rooms/r1': { id: 'r1', name: 'Room 1' },
      'attachments/file-1': file({}) as unknown as Documents[string],
      'attachments/file-1/chunks/0': { data: 'YWJj' },
    };
    const household = documentsToHousehold(documents);
    expect(household.rooms).toEqual([{ id: 'r1', name: 'Room 1' }]);
    expect(household.attachments.map((a) => a.id)).toEqual(['file-1']);
    expect(household.settings).toEqual({ ...DEFAULT_SETTINGS, landlordName: 'Example Property' });
    expect(household.periods).toEqual([]);
  });
});

describe('filesFromDocuments', () => {
  it('joins a file back together from its chunks in order', () => {
    const documents: Documents = {
      'attachments/file-1/chunks/1': { data: 'ghi' },
      'attachments/file-1/chunks/0': { data: 'abc' },
    };
    const result = filesFromDocuments(documents, [file({ chunks: 2 })]);
    expect(result.files).toEqual({ 'file-1': 'abcghi' });
    expect(result.missing).toEqual([]);
  });

  it('lists a file with a chunk missing instead of saving part of it', () => {
    const documents: Documents = { 'attachments/file-1/chunks/0': { data: 'abc' } };
    const result = filesFromDocuments(documents, [file({ chunks: 2 })]);
    expect(result.files).toEqual({});
    expect(result.missing.map((a) => a.id)).toEqual(['file-1']);
  });
});

describe('backupFilePaths', () => {
  const household = {
    ...buildSeedData(),
    periods: [{ id: 'p1', label: 'Water August 2026' }] as never,
    rooms: [{ id: 'r3', name: 'Room 3' }] as never,
    payments: [{ id: 'pay1', roomId: 'r3' }] as never,
  };

  it('puts each file under its bill, saying what it is', () => {
    const paths = backupFilePaths({
      ...household,
      attachments: [
        file({ id: 'a' }),
        file({ id: 'b', name: 'IMG_1.jpg', paymentId: 'pay1' }),
        file({ id: 'c', name: 'receipt.png', receipt: true }),
      ],
    });
    expect(paths).toEqual({
      a: 'Water August 2026/bill.pdf',
      b: 'Water August 2026/Payment from Room 3 - IMG_1.jpg',
      c: 'Water August 2026/Paid to landlord - receipt.png',
    });
  });

  it('numbers files with the same name, the older keeping the plain one', () => {
    const paths = backupFilePaths({
      ...household,
      attachments: [
        file({ id: 'newer', uploadedAt: '2026-09-02T00:00:00Z' }),
        file({ id: 'older', uploadedAt: '2026-09-01T00:00:00Z' }),
      ],
    });
    expect(paths.older).toBe('Water August 2026/bill.pdf');
    expect(paths.newer).toBe('Water August 2026/bill (2).pdf');
  });

  it('takes out characters a file name cannot hold', () => {
    const paths = backupFilePaths({
      ...household,
      periods: [{ id: 'p1', label: 'Power 1/2 Sept' }] as never,
      attachments: [file({ name: 'a:b?.pdf' })],
    });
    expect(paths['file-1']).toBe('Power 1-2 Sept/a-b-.pdf');
  });
});

describe('backupDate', () => {
  it('is the date in New Zealand, not in UTC', () => {
    expect(backupDate(new Date('2026-10-11T14:00:00Z'))).toBe('2026-10-12');
  });
});

describe('backupsToRemove', () => {
  it('keeps the last 30 days and the first backup of every month', () => {
    const dates = ['2026-07-01', '2026-07-02', '2026-08-03', '2026-08-04', '2026-09-20', '2026-10-11'];
    expect(backupsToRemove(dates.map(backupZipName), '2026-10-12')).toEqual([
      'pavshare-2026-07-02.zip',
      'pavshare-2026-08-04.zip',
    ]);
  });

  it('still recognises a backup named before the app was renamed', () => {
    expect(backupsToRemove(['bill-split-2026-07-02.zip', 'pavshare-2026-07-01.zip'], '2026-10-12')).toEqual([
      'bill-split-2026-07-02.zip',
    ]);
  });

  it('never touches a file not named as a backup', () => {
    expect(
      backupsToRemove(['notes.txt', '2020-01-01', 'pavshare-2020-01-01 (1).zip'], '2026-10-12'),
    ).toEqual([]);
  });
});

describe('planRestore', () => {
  it('changes nothing when the live data already matches', () => {
    const documents: Documents = { 'rooms/r1': { id: 'r1', name: 'Room 1' } };
    const reordered: Documents = { 'rooms/r1': { name: 'Room 1', id: 'r1' } };
    expect(planRestore(documents, reordered)).toEqual({ write: [], remove: [], created: 0 });
  });

  it('writes what differs and removes what the backup does not have', () => {
    const live: Documents = {
      'rooms/r1': { name: 'Renamed' },
      'attachments/new': { id: 'new' },
      'attachments/new/chunks/0': { data: 'x' },
    };
    const backup: Documents = {
      'rooms/r1': { name: 'Room 1' },
      'attachments/old': { id: 'old' },
      'attachments/old/chunks/0': { data: 'y' },
    };
    expect(planRestore(live, backup)).toEqual({
      write: ['attachments/old/chunks/0', 'attachments/old', 'rooms/r1'],
      remove: ['attachments/new', 'attachments/new/chunks/0'],
      created: 2,
    });
  });
});
