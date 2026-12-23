// Prints the tenant documents to docs/tenants/*.pdf from the live catalogues and the pictures in the cache.
//   node tools/docs/pictures.mjs        draw missing pictures (add group names to redraw them)
//   node tools/docs/build.mjs [ids]     all documents, or only those whose number or name starts with one of the ids
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './chrome.mjs';
import { drop, html, missed, num, table } from './lib.mjs';
import { CACHE, ROOT } from './world.mjs';
import land from './tenants-land.mjs';
import city from './tenants-city.mjs';
import country from './tenants-country.mjs';
import props, { CATS, catalogue, slug, TOTALS } from './tenants-props.mjs';

const OUT = path.join(ROOT, 'docs', 'tenants'), want = process.argv.slice(2), TMP = path.join(CACHE, 'html');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
const docs = [...land, ...city, ...country, ...props], file = d => `${d.no}-${d.id}.pdf`;
const vols = CATS.map((c, i) => ({ no: 'P' + String(i + 1).padStart(2, '0'), id: 'props-' + slug(c), title: 'Props: ' + c, make: () => catalogue(c), group: 'props-' + i }));
const link = d => `<a href="${file(d)}">${file(d)}</a>`;
const index = {
  no: '00', id: 'overview', title: 'Tenants of the world: overview', lead: `Every kind of thing that lives in a Seed Atlas world, what it depends on, how it forms and which variants it has. ${docs.length} documents and ${vols.length} catalogue volumes.`,
  needs: [['One seed', 'the text you type. The same seed always gives the same world']], feeds: [['Map, street view, floor plans, directions', 'all read the same world']],
  forms: `<p>The world is made in this order. Each step may use only what came before it.</p>${table(['Step', 'What is made', 'Uses', 'Document'], [['1', 'Elevation, temperature, moisture', 'seed', '01'], ['2', 'Countries and languages', 'land', '03'], ['3', 'Rivers', 'elevation, moisture', '02'], ['4', 'Cities, city regions, towns', 'coast, rivers, countries', '05'], ['5', 'Sites, ports', 'cities', '15'], ['6', 'Roads', 'cities, sites, ports, terrain', '13'], ['7', 'Farmland', 'cities, roads', '18'], ['8', 'Landmarks, countryside places, reserves', 'roads, coast, farmland', '04, 16'], ['9', 'Scenic roads', 'all other roads', '13'], ['10', 'Railways, stations, timetable, ferries', 'cities, roads, villages', '14, 15'], ['Later', 'Quarters, streets, blocks, buildings, people, floors', 'only when someone looks there', '06–11'], ['Later', 'Hinterland, farms, level crossings', 'only when someone looks there', '13, 17, 18'], ['Later', 'Walls, trees, lamps, props, gatherings', 'only when someone looks there', '12, 19–22']])}<p>The steps marked “later” store nothing. They are calculated again from the seed and the position, and always give the same result.</p>`,
  variants: `<h3>Documents</h3>${table(['No.', 'Tenant', 'File'], docs.map(d => [d.no, `<b>${d.title}</b><br>${d.lead}`, link(d)]))}<h3>Catalogue of props</h3><p>All ${num(TOTALS.looks)} looks of the ${num(TOTALS.items)} items, each with a picture and its variant number.</p>${table(['No.', 'Volume', 'File'], vols.map(d => [d.no, `<b>${d.title.slice(7)}</b>`, link(d)]))}`,
  choice: `<ul><li><b>Position decides.</b> Every choice is drawn from a number made of the seed and the place. Nothing depends on time or on the order in which you look.</li><li><b>Weights.</b> Where several variants are possible, each has a weight. Climate, use, country, city and wealth multiply it, and one is drawn with the weights as odds.</li><li><b>Two kinds of number.</b> <i>Elevation</i> runs from below 0 (water) to about 1; multiply by 5,200 for metres. <i>Temperature</i> runs from about −0.3 (polar) to 1 (hottest), <i>moisture</i> from about −0.4 (dry) to 0.4 (wet).</li><li><b>Variant ids.</b> A prop is written as <code>bench-417</code>: item and variant number. Walls and gates have names (<code>brick_wall</code>) with colour, topping and gate drawn separately.</li></ul>`,
  extra: '<h2>About the pictures</h2><p>All pictures come from the world with the seed “atlas”, drawn by the program itself. The caption gives the place; type the coordinates into the search box to go there. Where this world has no example of a variant, the table says so.</p>',
  files: [['world/World.js', 'the order of the steps'], ['world/catalog/', 'all catalogues'], ['tools/docs/', 'makes these documents: run <code>node tools/docs/pictures.mjs</code>, then <code>node tools/docs/build.mjs</code>']],
};
const all = [index, ...docs, ...vols].filter(d => !want.length || want.some(q => d.no.startsWith(q) || d.id.startsWith(q)));
const chrome = await launch();
try {
  for (const d of all) {
    const f = path.join(TMP, d.no + '.html'); fs.writeFileSync(f, html(d.make ? d.make() : d)); if (d.group) drop(d.group);
    const page = await chrome.page(pathToFileURL(f).href);
    await page.eval('Promise.all([...document.images].map(i => i.decode().catch(() => 0))).then(() => 1)');
    const pdf = await page.pdf({ displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: `<div style="font:7pt sans-serif;color:#777;width:100%;padding:0 13mm;display:flex;justify-content:space-between"><span>Seed Atlas · ${d.no} · ${d.title.replace(/&/g, '&amp;')}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`, preferCSSPageSize: true, printBackground: true });
    await page.close(); fs.writeFileSync(path.join(OUT, file(d)), pdf); fs.unlinkSync(f);
    console.log(file(d), (pdf.length / 1048576).toFixed(1) + ' MB');
  }
} finally { await chrome.close(); }
const M = {}; for (const m of missed()) { const [g, ...k] = m.split('/'); (M[g] = M[g] || []).push(k.join('/')); }
for (const [g, L] of Object.entries(M)) console.log(`without a picture: ${g} (${L.length}) ${L.slice(0, 40).join(' ')}`);
