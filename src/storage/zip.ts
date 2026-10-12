/** Just enough of the zip format to take one file out of a nightly backup. */

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
}

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_DIRECTORY = 0x06054b50;
const END_SEARCH = 22 + 0xffff;

export async function isZip(file: Blob): Promise<boolean> {
  const head = await bytesOf(file.slice(0, 4));
  return head.length === 4 && view(head).getUint32(0, true) === LOCAL_HEADER;
}

export async function listZip(zip: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, zip.size - END_SEARCH);
  const tail = await bytesOf(zip.slice(tailStart));
  const tailView = view(tail);
  let end = -1;
  for (let at = tail.length - 22; at >= 0; at--) {
    if (tailView.getUint32(at, true) === END_OF_DIRECTORY) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error('That zip is damaged: its list of files is missing.');

  const count = tailView.getUint16(end + 10, true);
  const directorySize = tailView.getUint32(end + 12, true);
  const directoryOffset = tailView.getUint32(end + 16, true);
  const directory = await bytesOf(zip.slice(directoryOffset, directoryOffset + directorySize));
  const directoryView = view(directory);
  const decoder = new TextDecoder();

  const entries: ZipEntry[] = [];
  let at = 0;
  for (let index = 0; index < count; index++) {
    if (at + 46 > directory.length || directoryView.getUint32(at, true) !== CENTRAL_HEADER) {
      throw new Error('That zip is damaged: its list of files does not read.');
    }
    const nameLength = directoryView.getUint16(at + 28, true);
    const extraLength = directoryView.getUint16(at + 30, true);
    const commentLength = directoryView.getUint16(at + 32, true);
    entries.push({
      name: decoder.decode(directory.subarray(at + 46, at + 46 + nameLength)),
      method: directoryView.getUint16(at + 10, true),
      compressedSize: directoryView.getUint32(at + 20, true),
      localHeaderOffset: directoryView.getUint32(at + 42, true),
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

export async function readZipEntry(zip: Blob, entry: ZipEntry): Promise<Uint8Array> {
  const header = await bytesOf(zip.slice(entry.localHeaderOffset, entry.localHeaderOffset + 30));
  const headerView = view(header);
  if (header.length < 30 || headerView.getUint32(0, true) !== LOCAL_HEADER) {
    throw new Error(`That zip is damaged: ${entry.name} does not read.`);
  }
  const start = entry.localHeaderOffset + 30 + headerView.getUint16(26, true) + headerView.getUint16(28, true);
  const packed = zip.slice(start, start + entry.compressedSize);

  if (entry.method === 0) return bytesOf(packed);
  if (entry.method === 8) {
    const unpacked = packed.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(unpacked).arrayBuffer());
  }
  throw new Error(`${entry.name} is packed in a way this cannot open.`);
}

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
