// Lists the files the film loads, with their real sizes, for an honest loading line.
import { readdir, stat, writeFile } from 'node:fs/promises';
const out = {}; for (const d of ['set', 'people']) for (const f of await readdir(`public/${d}`)) if (/\.(avif|webp)$/.test(f)) out[`${d}/${f}`] = (await stat(`public/${d}/${f}`)).size;
await writeFile('src/manifest.json', JSON.stringify(out, null, 1)); console.log(Object.values(out).reduce((a, b) => a + b, 0), 'bytes in', Object.keys(out).length, 'files');
