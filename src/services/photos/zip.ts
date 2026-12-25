/**
 * Zip files with nothing squeezed: photos are as small as they get, so all it takes is the names
 * and a checksum. Enough to open the file on any computer, and to read it back here.
 */

export interface Packed {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
}

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (table[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
/** Names are UTF-8. */
const FLAGS = 0x0800;
/** 1 January 1980, the first day that a zip knows. */
const NO_DATE = 0x0021;

/** What the entry in front of a file and the one in the list at the end have in common. */
function common(view: DataView, at: number, { size, crc, name }: Entry): void {
  view.setUint16(at, 20, true);
  view.setUint16(at + 2, FLAGS, true);
  view.setUint16(at + 8, NO_DATE, true);
  view.setUint32(at + 10, crc, true);
  view.setUint32(at + 14, size, true);
  view.setUint32(at + 18, size, true);
  view.setUint16(at + 22, name.length, true);
}

interface Entry {
  name: Uint8Array<ArrayBuffer>;
  size: number;
  crc: number;
  offset: number;
}

/** Reads one photo at a time, so that they are never all in memory. */
export async function writeZip(
  names: readonly string[],
  read: (index: number) => Promise<Blob | null>,
): Promise<Blob> {
  const parts: BlobPart[] = [];
  const entries: Entry[] = [];
  let offset = 0;
  for (const [index, label] of names.entries()) {
    const blob = await read(index);
    if (!blob) continue;
    const name = new TextEncoder().encode(label);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const entry = { name, size: blob.size, crc, offset };
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, LOCAL, true);
    common(header, 4, entry);
    parts.push(header, name, blob);
    entries.push(entry);
    offset += 30 + name.length + blob.size;
  }
  const start = offset;
  for (const entry of entries) {
    const line = new DataView(new ArrayBuffer(46));
    line.setUint32(0, CENTRAL, true);
    line.setUint16(4, 20, true);
    common(line, 6, entry);
    line.setUint32(42, entry.offset, true);
    parts.push(line, entry.name);
    offset += 46 + entry.name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, END, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, offset - start, true);
  end.setUint32(16, start, true);
  return new Blob([...parts, end], { type: 'application/zip' });
}

/** The files in a zip that was made here. Null when it is something else, or damaged. */
export function readZip(buffer: ArrayBuffer): Packed[] | null {
  const view = new DataView(buffer);
  const files: Packed[] = [];
  try {
    let at = 0;
    while (view.getUint32(at, true) === LOCAL) {
      const isPlain = view.getUint16(at + 8, true) === 0 && !(view.getUint16(at + 6, true) & 8);
      const crc = view.getUint32(at + 14, true);
      const size = view.getUint32(at + 18, true);
      const nameLength = view.getUint16(at + 26, true);
      const start = at + 30 + nameLength + view.getUint16(at + 28, true);
      const bytes = new Uint8Array(buffer, start, size);
      if (!isPlain || crc32(bytes) !== crc) return null;
      const name = new TextDecoder().decode(new Uint8Array(buffer, at + 30, nameLength));
      files.push({ name, bytes });
      at = start + size;
    }
  } catch {
    return null; // It ends in the middle of something.
  }
  return files.length > 0 ? files : null;
}
