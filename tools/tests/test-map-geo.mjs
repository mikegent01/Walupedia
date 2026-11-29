// Coastline layer: generated data is current and terrainAt() reads it right.
//   node tools/tests/test-map-geo.mjs
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { terrainAt, landPathD, hasMapGeo } = await import(
  pathToFileURL(join(ROOT, 'Reputation-Matrix2/app/pages/maps/map-geo.js')).href);

let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failed++;
};

let current = true;
try {
  execFileSync(process.execPath, [join(ROOT, 'tools/build-map-mask.mjs'), '--check'], { stdio: 'pipe' });
} catch { current = false; }
check('midlands-geo.json matches build-map-mask.mjs output', current);

const geo = JSON.parse(readFileSync(join(ROOT, 'Reputation-Matrix2/data/maps/midlands-geo.json'), 'utf8'));
check('the full map has a geo layer', hasMapGeo('assets/maps/fullmap.png'));
check('an unmapped image has none', !hasMapGeo('assets/maps/teyvat.png'));
check('the mainland is the biggest land polygon', geo.land[0].area > 50, `${geo.land[0].area}%²`);

// Points read off fullmap.png by eye (percent of 1920×1080).
const cases = [
  ['open sea, south-east', 95, 85, 'sea'],
  ['the Whispering Waves', 10, 55, 'sea'],
  ['the Black Lake', 72.9, 23.8, 'lake'],
  ['Aona\'s Scorn', 74.6, 10, 'lake'],
  ['the Forbidding Wastes', 68, 58, 'land'],
  ['Locke Wald forest', 42, 40, 'land'],
  ['the east island (Evervine)', 88, 55, 'land'],
];
for (const [name, x, y, want] of cases) {
  const got = terrainAt(geo, x, y);
  check(`${name} reads as ${want}`, got === want, got);
}
check('terrainAt without a layer is null', terrainAt(null, 50, 50) === null);
const d = landPathD(geo);
check('land clip path covers every land polygon', (d.match(/M/g) || []).length === geo.land.length);

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log('ALL MAP GEO TESTS PASS');
