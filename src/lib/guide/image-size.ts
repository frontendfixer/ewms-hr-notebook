// Pixel size of a guide screenshot, read from the first bytes of the file, so the page can reserve the
// space before the image loads. Pure (no fs): `load.ts` reads the bytes. WebP (the guide's format) and
// PNG are understood; anything else gives null and the image is shown without reserved space.

export type ImageSize = { width: number; height: number };

const ascii = (buf: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...buf.subarray(start, start + length));

export function readImageSize(buf: Uint8Array): ImageSize | null {
  // PNG: signature, then the IHDR chunk with big-endian width and height.
  if (buf.length >= 24 && buf[0] === 0x89 && ascii(buf, 1, 3) === "PNG") {
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }

  // WebP: "RIFF" size "WEBP", then one of three first chunks.
  if (buf.length >= 30 && ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WEBP") {
    const chunk = ascii(buf, 12, 4);
    if (chunk === "VP8 ") {
      // Lossy: 14-bit width and height after the 3-byte frame tag and 3-byte start code.
      return { width: (buf[26] | (buf[27] << 8)) & 0x3fff, height: (buf[28] | (buf[29] << 8)) & 0x3fff };
    }
    if (chunk === "VP8L") {
      // Lossless: a signature byte, then 14-bit (width - 1) and (height - 1) packed together.
      const bits = buf[21] | (buf[22] << 8) | (buf[23] << 16) | (buf[24] << 24);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") {
      // Extended: 24-bit (width - 1) and (height - 1).
      return {
        width: (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1,
        height: (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1,
      };
    }
  }
  return null;
}
