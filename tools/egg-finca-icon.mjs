/*
 * The Egg Finca — renders the home-screen icon (David's face) from the game's
 * own sprite data to resources/images/egg-finca-icon.png.
 *
 *   node tools/egg-finca-icon.mjs
 *
 * 180×180 is the size iOS uses for apple-touch-icon. iOS fills transparency
 * with black, so the whole square is painted: andean sky behind David, his
 * head and shoulders cropped from the 32×48 outlined sprite at 6× scale.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { SPRITES, toPixels, PALETTE } from '../resources/scripts/chicken-farm/sprites.js';

const SIZE = 180;
const SCALE = 6;
const CROP_X = 1; // sprite column at the icon's left edge (30 columns fit)
const CROP_Y = -3; // sprite row at the icon's top edge (negative = sky above his quiff)

const px = toPixels(SPRITES.david.frames.idle, SPRITES.david.outline);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const sky = hex(PALETTE.s);

// Raw RGB scanlines, each prefixed with filter byte 0.
const raw = Buffer.alloc(SIZE * (SIZE * 3 + 1));
for (let y = 0; y < SIZE; y++) {
    const row = y * (SIZE * 3 + 1);
    for (let x = 0; x < SIZE; x++) {
        const sx = CROP_X + Math.floor(x / SCALE);
        const sy = CROP_Y + Math.floor(y / SCALE);
        const c = px[sy]?.[sx];
        raw.set(c ? hex(c) : sky, row + 1 + x * 3);
    }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type: RGB

const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
]);
const out = new URL('../resources/images/egg-finca-icon.png', import.meta.url);
writeFileSync(out, png);
console.log(`wrote ${out.pathname} (${png.length} bytes)`);
