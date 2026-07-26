function writeUint32(target: Uint8Array, offset: number, value: number) {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function readUint32(source: Uint8Array, offset: number): number {
  return (
    source[offset] * 0x1000000 +
    (source[offset + 1] << 16) +
    (source[offset + 2] << 8) +
    source[offset + 3]
  );
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createPngDensityChunk(dpi: number): Uint8Array {
  const pixelsPerMetre = Math.max(1, Math.round(dpi / 0.0254));
  const chunk = new Uint8Array(21);
  writeUint32(chunk, 0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // pHYs
  writeUint32(chunk, 8, pixelsPerMetre);
  writeUint32(chunk, 12, pixelsPerMetre);
  chunk[16] = 1;
  writeUint32(chunk, 17, crc32(chunk.subarray(4, 17)));
  return chunk;
}

export function setPngDpi(source: Uint8Array, dpi: number): Uint8Array {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((byte, index) => source[index] === byte)) return source;
  const densityChunk = createPngDensityChunk(dpi);
  let offset = 8;
  let insertAt = 33;

  while (offset + 12 <= source.length) {
    const length = readUint32(source, offset);
    const type = String.fromCharCode(...source.subarray(offset + 4, offset + 8));
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > source.length) break;
    if (type === "IHDR") insertAt = chunkEnd;
    if (type === "pHYs") {
      const output = new Uint8Array(source.length - (12 + length) + densityChunk.length);
      output.set(source.subarray(0, offset), 0);
      output.set(densityChunk, offset);
      output.set(source.subarray(chunkEnd), offset + densityChunk.length);
      return output;
    }
    offset = chunkEnd;
  }

  const output = new Uint8Array(source.length + densityChunk.length);
  output.set(source.subarray(0, insertAt), 0);
  output.set(densityChunk, insertAt);
  output.set(source.subarray(insertAt), insertAt + densityChunk.length);
  return output;
}

export function setJpegDpi(source: Uint8Array, dpi: number): Uint8Array {
  if (source[0] !== 0xff || source[1] !== 0xd8) return source;
  const density = Math.max(1, Math.min(65535, Math.round(dpi)));
  const output = source.slice();

  for (let offset = 2; offset + 17 < output.length && offset < 128; ) {
    if (output[offset] !== 0xff) break;
    const marker = output[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const length = (output[offset + 2] << 8) | output[offset + 3];
    const isJfif =
      marker === 0xe0 &&
      output[offset + 4] === 0x4a &&
      output[offset + 5] === 0x46 &&
      output[offset + 6] === 0x49 &&
      output[offset + 7] === 0x46 &&
      output[offset + 8] === 0x00;
    if (isJfif) {
      output[offset + 11] = 1;
      output[offset + 12] = (density >>> 8) & 0xff;
      output[offset + 13] = density & 0xff;
      output[offset + 14] = (density >>> 8) & 0xff;
      output[offset + 15] = density & 0xff;
      return output;
    }
    if (length < 2) break;
    offset += 2 + length;
  }

  const jfif = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x02, 0x01,
    (density >>> 8) & 0xff, density & 0xff,
    (density >>> 8) & 0xff, density & 0xff,
    0x00, 0x00,
  ]);
  const withJfif = new Uint8Array(source.length + jfif.length);
  withJfif.set(source.subarray(0, 2), 0);
  withJfif.set(jfif, 2);
  withJfif.set(source.subarray(2), 2 + jfif.length);
  return withJfif;
}
