// The world the pictures and examples are taken from. Its checked road network is kept in node_modules/.cache, so only the first run is slow.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { World } from '../../public/js/world/index.js';

export const SEED = 'atlas';
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CACHE = path.join(ROOT, 'node_modules', '.cache', 'tenant-docs');
const HEAD = path.join(CACHE, 'net.json'), DATA = path.join(CACHE, 'net.bin');

export function openWorld() {
  fs.mkdirSync(CACHE, { recursive: true });
  let net = null;
  if (fs.existsSync(HEAD) && fs.existsSync(DATA)) {
    const h = JSON.parse(fs.readFileSync(HEAD, 'utf8')), b = fs.readFileSync(DATA);
    if (h.v === World.NETV && h.seed === SEED) net = { ...h, idx: Int32Array.from(h.idx), data: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) };
  }
  const w = new World(SEED, { net });
  if (!net) {
    const n = w.exportNet();
    fs.writeFileSync(DATA, Buffer.from(n.data.buffer, n.data.byteOffset, n.data.byteLength));
    fs.writeFileSync(HEAD, JSON.stringify({ v: n.v, seed: n.seed, keys: n.keys, idx: [...n.idx] }));
  }
  return w;
}
