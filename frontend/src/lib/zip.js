// Minimal zip writer (stored, no compression) and reader (stored + deflate) with no dependencies.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  return table;
})();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function dosTime(date) {
  return { time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate() };
}

// entries: [{ path, data: Uint8Array | string | Blob }]
export async function createZip(entries) {
  const encoder = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const { time, date } = dosTime(new Date());
  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const data = typeof entry.data === 'string' ? encoder.encode(entry.data)
      : entry.data instanceof Blob ? new Uint8Array(await entry.data.arrayBuffer()) : entry.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true); local.setUint16(10, time, true); local.setUint16(12, date, true);
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    parts.push(local.buffer, name, data);
    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true); header.setUint16(4, 20, true); header.setUint16(6, 20, true); header.setUint16(8, 0x0800, true);
    header.setUint16(10, 0, true); header.setUint16(12, time, true); header.setUint16(14, date, true);
    header.setUint32(16, crc, true); header.setUint32(20, data.length, true); header.setUint32(24, data.length, true);
    header.setUint16(28, name.length, true); header.setUint32(42, offset, true);
    central.push(header.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Returns [{ path, data: Uint8Array }], dropping a single shared top-level folder.
export async function readZip(blob) {
  const buffer = new Uint8Array(await blob.arrayBuffer()), view = new DataView(buffer.buffer);
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('That file is not a valid zip archive.');
  const count = view.getUint16(end + 10, true);
  let pointer = view.getUint32(end + 16, true);
  const decoder = new TextDecoder(), result = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(pointer, true) !== 0x02014b50) throw new Error('The zip archive is damaged.');
    const method = view.getUint16(pointer + 10, true), compressed = view.getUint32(pointer + 20, true);
    const nameLength = view.getUint16(pointer + 28, true), extra = view.getUint16(pointer + 30, true), comment = view.getUint16(pointer + 32, true);
    const localOffset = view.getUint32(pointer + 42, true);
    const path = decoder.decode(buffer.subarray(pointer + 46, pointer + 46 + nameLength));
    pointer += 46 + nameLength + extra + comment;
    if (path.endsWith('/') || path.startsWith('__MACOSX/') || path.split('/').pop() === '.DS_Store') continue;
    const start = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    const raw = buffer.subarray(start, start + compressed);
    if (method !== 0 && method !== 8) throw new Error(`"${path}" uses an unsupported zip compression method.`);
    result.push({ path, data: method === 8 ? await inflate(raw) : raw.slice() });
  }
  const tops = new Set(result.map(e => (e.path.includes('/') ? e.path.split('/')[0] : '')));
  if (tops.size === 1 && !tops.has('')) { const prefix = [...tops][0] + '/'; result.forEach(e => { e.path = e.path.slice(prefix.length); }); }
  return result;
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
