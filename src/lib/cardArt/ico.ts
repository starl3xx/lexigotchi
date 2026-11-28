/**
 * An `.ico` file from square pictures: the site's `/favicon.ico` (the owner's choice 6A from the
 * share picture audit, decisions.md #74).
 *
 * Every page names its icon in a tag, so a browser never asked for `/favicon.ico`. A robot or an
 * old app that asks for that address by habit got "not found". The file is logo A at 16, 32, and
 * 48 pixels, made by `npm run brand:art` from the same drawing as every other icon.
 *
 * Each picture is stored the old way, as an uncompressed bitmap, and never as a PNG inside the
 * file: the readers that still ask for this address are the ones that may not know the newer form.
 * That costs nothing here (about 15 kB in all).
 *
 * Pure, so its bytes can be tested without a browser.
 */

/** One square picture: its side in pixels, and its pixels as RGBA bytes, rows from the top. */
export type IcoPicture = { size: number; rgba: Uint8Array };

export const FAVICON_SIZES = [16, 32, 48] as const;
export const FAVICON_FILE = "public/favicon.ico";

const HEADER = 6;
const ENTRY = 16;
const BITMAP_HEADER = 40;

/** A row of the one-bit mask, padded to four bytes as the format asks. */
const maskRow = (size: number) => Math.ceil(size / 32) * 4;

/** The bytes of an `.ico` holding `pictures`, smallest first as given. Sides of 1 to 255 pixels. */
export function icoOf(pictures: readonly IcoPicture[]): Uint8Array {
  for (const p of pictures) {
    if (!Number.isInteger(p.size) || p.size < 1 || p.size > 255) throw new Error(`an icon's side is 1 to 255 pixels, not ${p.size}`);
    if (p.rgba.length !== p.size * p.size * 4) throw new Error(`a ${p.size} px icon has ${p.size * p.size * 4} bytes of pixels, not ${p.rgba.length}`);
  }
  const bodies = pictures.map((p) => BITMAP_HEADER + p.size * p.size * 4 + p.size * maskRow(p.size));
  const out = new Uint8Array(HEADER + ENTRY * pictures.length + bodies.reduce((a, b) => a + b, 0));
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true); // an icon (2 would be a cursor)
  view.setUint16(4, pictures.length, true);
  let at = HEADER + ENTRY * pictures.length;
  pictures.forEach((p, i) => {
    const entry = HEADER + ENTRY * i;
    out[entry] = p.size;
    out[entry + 1] = p.size;
    view.setUint16(entry + 4, 1, true); // colour planes
    view.setUint16(entry + 6, 32, true); // bits a pixel
    view.setUint32(entry + 8, bodies[i]!, true);
    view.setUint32(entry + 12, at, true);
    view.setUint32(at, BITMAP_HEADER, true);
    view.setInt32(at + 4, p.size, true);
    view.setInt32(at + 8, p.size * 2, true); // the picture and its mask, one over the other
    view.setUint16(at + 12, 1, true);
    view.setUint16(at + 14, 32, true);
    view.setUint32(at + 20, p.size * p.size * 4 + p.size * maskRow(p.size), true);
    // pixels: rows from the BOTTOM, each pixel blue, green, red, alpha
    let px = at + BITMAP_HEADER;
    for (let y = p.size - 1; y >= 0; y--) {
      for (let x = 0; x < p.size; x++) {
        const s = (y * p.size + x) * 4;
        out[px++] = p.rgba[s + 2]!;
        out[px++] = p.rgba[s + 1]!;
        out[px++] = p.rgba[s]!;
        out[px++] = p.rgba[s + 3]!;
      }
    }
    // the mask: a set bit hides a pixel, for a reader that ignores alpha. Rows from the bottom too.
    for (let y = p.size - 1; y >= 0; y--) {
      for (let x = 0; x < p.size; x++) if (p.rgba[(y * p.size + x) * 4 + 3]! < 128) out[px + (x >> 3)]! |= 0x80 >> (x & 7);
      px += maskRow(p.size);
    }
    at += bodies[i]!;
  });
  return out;
}

/** What an `.ico`'s bytes say they hold: each picture's side, bits a pixel, and whether its entry and its bitmap agree. */
export function icoPictures(bytes: Uint8Array): { size: number; bits: number; sound: boolean; pixel(x: number, y: number): [number, number, number, number] }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== 1) throw new Error("not an .ico file");
  return Array.from({ length: view.getUint16(4, true) }, (_, i) => {
    const entry = HEADER + ENTRY * i;
    const size = bytes[entry]!;
    const length = view.getUint32(entry + 8, true);
    const at = view.getUint32(entry + 12, true);
    const sound =
      bytes[entry + 1] === size &&
      at + length <= bytes.length &&
      view.getUint32(at, true) === BITMAP_HEADER &&
      view.getInt32(at + 4, true) === size &&
      view.getInt32(at + 8, true) === size * 2 &&
      view.getUint32(at + 16, true) === 0 && // uncompressed
      length === BITMAP_HEADER + size * size * 4 + size * maskRow(size);
    const pixel = (x: number, y: number): [number, number, number, number] => {
      const s = at + BITMAP_HEADER + ((size - 1 - y) * size + x) * 4;
      return [bytes[s + 2]!, bytes[s + 1]!, bytes[s]!, bytes[s + 3]!];
    };
    return { size, bits: view.getUint16(entry + 6, true), sound, pixel };
  });
}
