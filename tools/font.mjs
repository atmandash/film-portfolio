// Turns Antonio Bold into plain outlines, so the giant letters can be built as solid geometry.
import { readFile, writeFile } from 'node:fs/promises';
import wawoff from 'wawoff2';
import opentype from 'opentype.js';
const buf = Buffer.from(await wawoff.decompress(await readFile('node_modules/@fontsource/antonio/files/antonio-latin-700-normal.woff2')));
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,'& -/+’";
const U = font.unitsPerEm, cap = font.tables.os2.sCapHeight || font.charToGlyph('H').getMetrics().yMax;
const glyphs = {}, kern = {};
for (const c of chars) {
  const g = font.charToGlyph(c), path = g.getPath(0, 0, U);
  glyphs[c] = { w: +(g.advanceWidth / cap).toFixed(4), d: path.commands.map((k) => [k.type, ...['x1', 'y1', 'x2', 'y2', 'x', 'y'].filter((n) => n in k).map((n) => +((n[0] === 'y' ? -k[n] : k[n]) / cap).toFixed(4))]) };
}
// The tail of the Q is a loose piece in the font. Join it to the bowl, so the letter survives being cut out of a wall.
{
  const d = glyphs.Q.d.slice(glyphs.Q.d.findIndex((k, i) => i && k[0] === 'M')), i = d.findIndex((k) => k[0] === 'Q' && k[3] === 0.4821), j = d.findIndex((k, n) => n > i && k[0] === 'M');
  glyphs.Q.d = [...d.slice(0, i + 1), ['L', 0.575, 0.018], ['L', 0.487, -0.078], ['L', 0.4, 0.014], ['Q', 0.356, -0.0114, 0.2852, -0.0114], ...d.slice(j)];
}
for (const a of chars) for (const b of chars) { const k = font.getKerningValue(font.charToGlyph(a), font.charToGlyph(b)); if (k) kern[a + b] = +(k / cap).toFixed(4); }
await writeFile('src/film/antonio.json', JSON.stringify({ glyphs, kern }));
console.log(Object.keys(glyphs).length, 'glyphs', Object.keys(kern).length, 'kerning pairs, cap', cap, 'of', U);
