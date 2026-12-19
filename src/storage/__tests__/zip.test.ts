import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildExampleHousehold } from '../../domain/__tests__/exampleHousehold';
import { readSnapshotFile, snapshotJson } from '../snapshot';
import { isZip, listZip, readZipEntry } from '../zip';

function makeZip(entries: Array<{ name: string; text: string; deflate?: boolean }>): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const raw = encoder.encode(entry.text);
    const data = entry.deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const method = entry.deflate ? 8 : 0;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(8, method, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(10, method, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, raw.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    index.push(new Uint8Array(central.buffer), name);

    offset += 30 + name.length + data.length;
  }
  const indexSize = index.reduce((total, part) => total + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, indexSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)].map((part) => part.slice()));
}

describe('zip', () => {
  it('lists and reads both stored and deflated entries', async () => {
    const zip = makeZip([
      { name: 'README.txt', text: 'hello' },
      { name: 'files/July/bill.txt', text: 'power '.repeat(500), deflate: true },
    ]);
    expect(await isZip(zip)).toBe(true);

    const entries = await listZip(zip);
    expect(entries.map((e) => e.name)).toEqual(['README.txt', 'files/July/bill.txt']);
    const decode = async (i: number) => new TextDecoder().decode(await readZipEntry(zip, entries[i]!));
    expect(await decode(0)).toBe('hello');
    expect(await decode(1)).toBe('power '.repeat(500));
  });

  it('knows a JSON file is not a zip', async () => {
    expect(await isZip(new Blob(['{"rooms":[]}']))).toBe(false);
  });
});

describe('readSnapshotFile', () => {
  const household = buildExampleHousehold();
  const copy = snapshotJson(household, { 'file-1': 'YWJj' });

  it('takes a nightly backup zip as it is, files and all', async () => {
    const zip = makeZip([
      { name: 'README.txt', text: 'Pavshare backup' },
      { name: 'documents.json', text: '[]', deflate: true },
      { name: 'data.json', text: copy, deflate: true },
    ]);
    const snapshot = await readSnapshotFile(zip);
    expect(snapshot.data.rooms).toEqual(household.rooms);
    expect(snapshot.files).toEqual({ 'file-1': 'YWJj' });
  });

  it('finds data.json in a folder, for a backup zipped again by hand', async () => {
    const zip = makeZip([{ name: 'pavshare-2026-10-12/data.json', text: copy, deflate: true }]);
    expect((await readSnapshotFile(zip)).data.periods).toEqual(household.periods);
  });

  it('still takes the copy Settings saves', async () => {
    expect((await readSnapshotFile(new Blob([copy]))).files).toEqual({ 'file-1': 'YWJj' });
  });

  it('says so when a zip is not a backup', async () => {
    const zip = makeZip([{ name: 'photos/receipt.png', text: 'not really' }]);
    await expect(readSnapshotFile(zip)).rejects.toThrow(/no data.json/);
  });
});
