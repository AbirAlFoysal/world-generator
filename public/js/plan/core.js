// Floor plans — shared basics: seeded random, finishes & building palette, the room-type registry T.
// Units are metres; x runs along the long side of the building, y across it, the street / entrance side is at the bottom.

export const rng = s => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const hs = (...a) => { let h = 2166136261 >>> 0; for (const v of a) { h = Math.imul(h ^ (v | 0), 16777619); h ^= h >>> 15; } return h >>> 0; };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const WL = 0.08;                       // half an internal wall: furniture keeps clear of it
export const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
export const cm = v => Math.round(v * 100);

// ------------------------------------------------------------------ finishes & building palette
export const FIN = {
  oak: ['#dcc096', 'oak boards'], walnut: ['#a07a57', 'walnut boards'], ash: ['#eadcbf', 'pale ash boards'], herring: ['#d2aa78', 'herringbone oak parquet'], bamboo: ['#ddc894', 'bamboo boards'],
  tileW: ['#eeece6', 'white porcelain tiles'], tileG: ['#d5dadc', 'grey porcelain tiles'], terra: ['#d9a582', 'terracotta tiles'], marble: ['#f3f0ea', 'marble'], slate: ['#b3b7ba', 'slate tiles'],
  carpetB: ['#cdbfae', 'beige carpet'], carpetG: ['#b3bac3', 'grey carpet'], carpetS: ['#bcc2a6', 'sage carpet'], carpetR: ['#d4b6b1', 'dusty-rose carpet'], carpetN: ['#8f9bb0', 'navy-fleck carpet tiles'],
  vinylG: ['#dde1db', 'grey vinyl'], vinylB: ['#d8e1e9', 'blue-grey vinyl'], vinylH: ['#e2ebe6', 'seamless anti-slip vinyl'], conc: ['#d3d3cf', 'polished concrete'], epoxy: ['#c7d0d4', 'epoxy-coated concrete'],
  deckP: ['#c4c6c8', 'concrete deck, painted bays'], rubber: ['#8b989c', 'rubber sports floor'], maple: ['#e8cb98', 'sprung maple sports floor'], stone: ['#dcd6c9', 'stone flags'], straw: ['#d8c79c', 'concrete & straw bedding'],
  deck: ['#c49a6c', 'timber decking'], red: ['#a65252', 'red auditorium carpet'], green: ['#b5cf9b', 'sedum green roof'], membrane: ['#cfd1d3', 'grey roof membrane'], gravel: ['#d9d5cc', 'gravel ballast'],
  tiles: ['#c06a55', 'clay roof tiles'], slateR: ['#6b7077', 'slate roof'], steel: ['#9fa4a8', 'profiled steel roof'], glass: ['#dcedf3', 'glazing'], terrace: ['#e4dccd', 'roof terrace tiles'], blue: ['#7cc3e0', 'pool water'], ice: ['#e9f4f8', 'ice'], lino: ['#e6dcc8', 'linoleum'], earth: ['#cdb790', 'beaten earth']
};
const PICK = (r, a) => a[Math.floor(r() * a.length)];
export function palette(bseed, q) {
  const r = rng(hs(bseed, 0xdec0)), rq = rng(hs(bseed, q + 101, 0xf1));
  const p = {
    style: PICK(r, ['Scandinavian', 'industrial', 'classic', 'modern', 'rustic', 'minimalist', 'mid-century']),
    wood: PICK(r, ['oak', 'ash', 'walnut', 'herring', 'bamboo']), tile: PICK(r, ['tileW', 'tileG', 'terra', 'marble', 'slate']), carpet: PICK(r, ['carpetB', 'carpetG', 'carpetS', 'carpetR']),
    sofa: PICK(r, [['#55707d', 'slate-blue fabric'], ['#7d8c6c', 'olive linen'], ['#bba98f', 'oatmeal linen'], ['#6e5262', 'plum velvet'], ['#37454d', 'charcoal wool'], ['#c47d5c', 'rust velvet'], ['#ddd5c7', 'cream bouclé'], ['#3e6d60', 'teal velvet']]),
    linen: PICK(r, [['#f5f3ee', 'white cotton'], ['#d2dce6', 'pale-blue cotton'], ['#ead8c7', 'sand linen'], ['#cdd6c3', 'sage linen'], ['#e8cbcb', 'blush cotton'], ['#a5aeb9', 'grey jersey']]),
    kitchen: PICK(r, [['#f6f5f1', 'white gloss'], ['#59646e', 'anthracite matt'], ['#aabba8', 'sage shaker'], ['#35506a', 'navy shaker'], ['#c9a47e', 'oak veneer'], ['#dcd7cf', 'cashmere matt']]),
    top: PICK(r, ['white quartz', 'black granite', 'solid oak', 'concrete-look laminate', 'terrazzo']),
    wood2: PICK(r, [['#b98c60', 'oak'], ['#74513a', 'walnut'], ['#e5d5b8', 'birch'], ['#454545', 'black-stained ash'], ['#f2f1ee', 'white lacquer']]),
    accent: PICK(r, [['#d9a441', 'mustard'], ['#c4593b', 'terracotta'], ['#4c7a9b', 'denim blue'], ['#7a9c6b', 'sage'], ['#9b6b9e', 'mauve'], ['#2f2f2f', 'black']]),
  };
  // this floor's own choices
  p.bedFloor = rq() < 0.55 ? p.wood : PICK(rq, ['carpetB', 'carpetG', 'carpetS', 'carpetR']);
  p.kids = PICK(rq, [['#f2c14e', 'sunflower'], ['#7fb7be', 'aqua'], ['#e58f8f', 'coral'], ['#9ccc65', 'lime'], ['#b39ddb', 'lavender']]);
  p.linen2 = PICK(rq, [['#f5f3ee', 'white cotton'], ['#d2dce6', 'pale-blue cotton'], ['#ead8c7', 'sand linen'], ['#cdd6c3', 'sage linen'], ['#e8cbcb', 'blush cotton'], ['#5d6b7a', 'navy cotton']]);
  p.rug = PICK(rq, [['#c9b79c', 'jute'], ['#8e5b4b', 'red kilim'], ['#7b8ea3', 'blue wool'], ['#d7d0c5', 'cream wool'], ['#5f6f5a', 'green wool']]);
  p.office = PICK(r, ['carpetN', 'carpetG', 'carpetB']);
  return p;
}
// room types: floor finish + windows wanted + furnishing
export const T = {};
export const finOf = (P, t) => { const d = T[t]; const f = d && d.fin ? (typeof d.fin === 'function' ? d.fin(P) : d.fin) : 'vinylG'; return FIN[f] ? f : 'vinylG'; };
export const r10 = v => Math.round(v * 10) / 10;

