import assert from "node:assert/strict";
import test from "node:test";
import { setJpegDpi, setPngDpi } from "../../../lib/image-density.ts";

test("writes 300 DPI into an existing JPEG JFIF header", () => {
  const jpeg = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x01, 0x00,
    0x00, 0x01, 0x00, 0x01,
    0x00, 0x00,
    0xff, 0xd9,
  ]);
  const result = setJpegDpi(jpeg, 300);
  assert.equal(result[13], 1);
  assert.equal((result[14] << 8) | result[15], 300);
  assert.equal((result[16] << 8) | result[17], 300);
});

test("inserts a PNG pHYs chunk with the requested physical density", () => {
  const png = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    0, 0, 0, 13, 73, 72, 68, 82,
    0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0,
  ]);
  const result = setPngDpi(png, 300);
  assert.equal(String.fromCharCode(...result.subarray(37, 41)), "pHYs");
  const pixelsPerMetre =
    result[41] * 0x1000000 + (result[42] << 16) + (result[43] << 8) + result[44];
  assert.equal(pixelsPerMetre, 11811);
  assert.equal(result[49], 1);
});
