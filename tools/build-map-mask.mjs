#!/usr/bin/env node
// Trace the coastline and lakes of a painted map into vector polygons.
//
//   node tools/build-map-mask.mjs                 # write the geo file
//   node tools/build-map-mask.mjs --check         # exit 1 if the committed file is stale
//   node tools/build-map-mask.mjs --preview out.png   # also write a debug overlay
//
// Output coordinates are percentages of the image (0–100), the same space as
// POI x/y, so the map code can use them without any transform. The PNG stays
// the visual basemap; this file is the data layer (land mask + lakes).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from './lib/png-decode.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MAPS = {
  midlands_full: {
    image: 'Reputation-Matrix2/assets/maps/fullmap.png',
    out: 'Reputation-Matrix2/data/maps/midlands-geo.json',
    // Smooth blue snow shading that passes every water test; boxes in percent.
    notLakes: [{ box: [0, 0, 24, 14], why: "snow shading in Venamoranth's Arm" }],
  },
};
const CFG = {
  cell: 2,          // px per grid cell
  textureRadius: 4, // px; window for the smoothness test
  maxTexture: 14,   // luminance s.d. above this is terrain art, not water
  growCells: 6,     // how far water may grow from smooth seeds into textured blue
  smoothPasses: 2,  // 3x3 majority filter passes
  minIsland: 80,    // cells; smaller land specks in the sea are labels/clouds
  minLake: 60,      // cells; smaller inland water is river/paint noise
  tolerance: 0.12,  // Douglas–Peucker tolerance, in percent units
};

/* Water: green and blue both clearly above red. Snow/permafrost are near-neutral
   grey, desert/forest/mountain are red- or green-dominant with low blue. */
const isWater = (r, g, b) => g - r >= 10 && b - r >= 10;

/* Painted water is smooth (local luminance s.d. ~1–9); blue-shaded mountain
   snow has the same hue but is busy (s.d. 15–55). Measured on fullmap.png. */
function smoothness(im, radius) {
  const { width: w, height: h, data } = im, S = new Float64Array((w + 1) * (h + 1)), S2 = new Float64Array(S.length);
  for (let y = 0; y < h; y++) {
    let row = 0, row2 = 0;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, v = (data[o] + data[o + 1] + data[o + 2]) / 3;
      row += v; row2 += v * v;
      const i = (y + 1) * (w + 1) + x + 1;
      S[i] = S[i - w - 1] + row; S2[i] = S2[i - w - 1] + row2;
    }
  }
  return (x, y) => {
    const x0 = Math.max(0, x - radius), y0 = Math.max(0, y - radius);
    const x1 = Math.min(w, x + radius + 1), y1 = Math.min(h, y + radius + 1);
    const box = A => A[y1 * (w + 1) + x1] - A[y0 * (w + 1) + x1] - A[y1 * (w + 1) + x0] + A[y0 * (w + 1) + x0];
    const n = (x1 - x0) * (y1 - y0), m = box(S) / n;
    return Math.sqrt(Math.max(0, box(S2) / n - m * m));
  };
}

/* Hysteresis: smooth water-coloured cells are seeds; water then grows a few
   cells into merely water-coloured ones. That recovers the wave-textured
   shallows along coasts without flooding blue-shaded snow far inland. */
function classify(im) {
  const W = Math.floor(im.width / CFG.cell), H = Math.floor(im.height / CFG.cell);
  const hue = new Uint8Array(W * H), water = new Uint8Array(W * H), half = (CFG.cell * CFG.cell) / 2;
  const sd = smoothness(im, CFG.textureRadius);
  let frontier = [];
  for (let gy = 0; gy < H; gy++) for (let gx = 0; gx < W; gx++) {
    let n = 0;
    for (let dy = 0; dy < CFG.cell; dy++) for (let dx = 0; dx < CFG.cell; dx++) {
      const px = gx * CFG.cell + dx, py = gy * CFG.cell + dy, o = (py * im.width + px) * 4;
      if (isWater(im.data[o], im.data[o + 1], im.data[o + 2])) n++;
    }
    const i = gy * W + gx;
    hue[i] = n >= half ? 1 : 0;
    const cx = gx * CFG.cell + (CFG.cell >> 1), cy = gy * CFG.cell + (CFG.cell >> 1);
    if (hue[i] && sd(cx, cy) < CFG.maxTexture) { water[i] = 1; frontier.push(i); }
  }
  for (let step = 0; step < CFG.growCells && frontier.length; step++) {
    const next = [];
    for (const i of frontier) {
      const x = i % W, y = (i - x) / W;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (hue[j] && !water[j]) { water[j] = 1; next.push(j); }
      }
    }
    frontier = next;
  }
  return { W, H, water };
}

function majority(mask, W, H) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
      s += mask[yy * W + xx]; n++;
    }
    out[y * W + x] = s * 2 > n ? 1 : 0;
  }
  return out;
}

/* 4-connected components of cells where mask[i] === value. */
function components(mask, W, H, value) {
  const label = new Int32Array(mask.length).fill(-1), comps = [];
  const stack = [];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== value || label[i] >= 0) continue;
    const id = comps.length, cells = [];
    let border = false;
    label[i] = id; stack.push(i);
    while (stack.length) {
      const c = stack.pop(); cells.push(c);
      const x = c % W, y = (c - x) / W;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border = true;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (mask[j] === value && label[j] < 0) { label[j] = id; stack.push(j); }
      }
    }
    comps.push({ id, cells, border });
  }
  return comps;
}

/* Boundary of a cell set as closed rings of lattice corners (clockwise on
   screen). Diagonal pinches resolve by preferring right turns. */
function traceRings(inSet, W, H) {
  const out = new Map(), V = W + 1, key = (x, y) => y * V + x;
  const add = (x0, y0, x1, y1) => {
    const k = key(x0, y0);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push([x1, y1]);
  };
  const has = (x, y) => x >= 0 && y >= 0 && x < W && y < H && inSet(y * W + x);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!has(x, y)) continue;
    if (!has(x, y - 1)) add(x, y, x + 1, y);
    if (!has(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!has(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!has(x - 1, y)) add(x, y + 1, x, y);
  }
  const rings = [];
  for (const [startKey, list] of out) {
    while (list.length) {
      const sx = startKey % V, sy = (startKey - sx) / V;
      const ring = [[sx, sy]];
      let [px, py] = [sx, sy], [cx, cy] = list.pop();
      while (!(cx === sx && cy === sy)) {
        ring.push([cx, cy]);
        const nexts = out.get(key(cx, cy));
        const dx = cx - px, dy = cy - py;
        // right turn on screen (y down) is (-dy, dx); then straight; then left
        const prefs = [[-dy, dx], [dx, dy], [dy, -dx]];
        let idx = 0;
        for (const [ex, ey] of prefs) {
          idx = nexts.findIndex(([nx, ny]) => nx - cx === ex && ny - cy === ey);
          if (idx >= 0) break;
        }
        if (idx < 0) idx = 0;
        const [nx, ny] = nexts.splice(idx, 1)[0];
        [px, py, cx, cy] = [cx, cy, nx, ny];
      }
      rings.push(ring);
    }
  }
  return rings;
}

function dp(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-12;
    let best = -1, far = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (d > far) { far = d; best = i; }
    }
    if (far > tol && best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function simplifyRing(ring, tol) {
  // split the closed ring at its two mutually farthest-ish points, simplify each half
  let far = 0, j = 0;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > far) { far = d; j = i; }
  }
  const a = dp(ring.slice(0, j + 1), tol), b = dp([...ring.slice(j), ring[0]], tol);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

const area = ring => {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
};
const r2 = v => Math.round(v * 100) / 100;

function build(spec) {
  const im = decodePng(join(ROOT, spec.image));
  let { W, H, water } = classify(im);
  for (let i = 0; i < CFG.smoothPasses; i++) water = majority(water, W, H);

  // Ocean = water reachable from the image edge; everything else is land or lake.
  const waterComps = components(water, W, H, 1);
  const kind = new Uint8Array(W * H); // 0 land, 1 ocean, 2 lake
  const excluded = c => {
    let sx = 0, sy = 0;
    for (const i of c.cells) { sx += i % W; sy += Math.floor(i / W); }
    const x = (sx / c.cells.length) * 100 / W, y = (sy / c.cells.length) * 100 / H;
    return (spec.notLakes || []).some(({ box: [x0, y0, x1, y1] }) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  };
  for (const c of waterComps) {
    const k = c.border ? 1 : c.cells.length >= CFG.minLake && !excluded(c) ? 2 : 0;
    for (const i of c.cells) kind[i] = k;
  }
  // Drop specks of "land" in the ocean (labels, clouds, compass art).
  const notOcean = Uint8Array.from(kind, k => (k === 1 ? 0 : 1));
  for (const c of components(notOcean, W, H, 1)) {
    if (c.cells.length < CFG.minIsland) for (const i of c.cells) kind[i] = 1;
  }

  const sx = 100 / W, sy = 100 / H;
  const toPct = ring => ring.map(([x, y]) => [x * sx, y * sy]);
  const finish = (rings, prefix) => rings
    .map(r => simplifyRing(toPct(r), CFG.tolerance))
    .filter(r => r.length >= 3)
    .map(r => ({ ring: r.map(([x, y]) => [r2(x), r2(y)]), area: r2(Math.abs(area(r))) }))
    .filter(r => r.area > 0)
    .sort((a, b) => b.area - a.area || a.ring[0][0] - b.ring[0][0] || a.ring[0][1] - b.ring[0][1])
    .map((r, i) => ({ id: `${prefix}-${i + 1}`, area: r.area, centroid: centroid(r.ring), ring: r.ring }));

  // Land rings: outer boundary of land+lakes (lakes are separate polygons, not holes).
  const landRings = traceRings(i => kind[i] !== 1, W, H).filter(r => area(r) > 0);
  const lakeRings = traceRings(i => kind[i] === 2, W, H).filter(r => area(r) > 0);
  return {
    geo: {
      map: Object.keys(MAPS).find(k => MAPS[k] === spec),
      source: spec.image.replace(/^Reputation-Matrix2\//, ''),
      generatedBy: 'tools/build-map-mask.mjs — do not hand-edit; regions belong in a separate file',
      space: 'percent',
      image: { width: im.width, height: im.height },
      settings: CFG,
      land: finish(landRings, 'land'),
      lakes: finish(lakeRings, 'lake'),
    },
    im, kind, W, H,
  };
}

function centroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  return a ? [r2(cx / (3 * a)), r2(cy / (3 * a))] : ring[0];
}

/* Debug overlay: ocean tinted red, lakes tinted blue, on a darkened basemap. */
function writePreview(path, { im, kind, W }) {
  const { width, height, data } = im, rowLen = width * 3 + 1;
  const raw = Buffer.alloc(rowLen * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowLen] = 0;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4, p = y * rowLen + 1 + x * 3;
      const gx = Math.min(W - 1, Math.floor(x / CFG.cell)), gy = Math.floor(y / CFG.cell);
      const k = kind[Math.min(kind.length - 1, gy * W + gx)];
      const tint = k === 1 ? [200, 40, 40] : k === 2 ? [40, 80, 255] : null;
      for (let c = 0; c < 3; c++) raw[p + c] = tint ? (data[o + c] + tint[c]) >> 1 : data[o + c];
    }
  }
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(tb));
    return Buffer.concat([len, tb, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(path, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]));
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const args = process.argv.slice(2);
const check = args.includes('--check');
const pi = args.indexOf('--preview');
let stale = 0;
for (const spec of Object.values(MAPS)) {
  const res = build(spec);
  const text = JSON.stringify(res.geo, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1,$2]') + '\n';
  const outPath = join(ROOT, spec.out);
  if (check) {
    const cur = existsSync(outPath) ? readFileSync(outPath, 'utf8').replace(/\r\n/g, '\n') : '';
    if (cur !== text) { console.error(`STALE ${spec.out} — run node tools/build-map-mask.mjs`); stale++; }
    else console.log(`ok ${spec.out}`);
  } else {
    writeFileSync(outPath, text);
    const pts = [...res.geo.land, ...res.geo.lakes].reduce((n, r) => n + r.ring.length, 0);
    console.log(`wrote ${spec.out}: ${res.geo.land.length} land, ${res.geo.lakes.length} lakes, ${pts} points, ${(text.length / 1024).toFixed(1)} KB`);
  }
  if (pi >= 0 && args[pi + 1]) { writePreview(args[pi + 1], res); console.log(`preview ${args[pi + 1]}`); }
}
process.exit(stale ? 1 : 0);
