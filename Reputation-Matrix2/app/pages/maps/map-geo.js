/* Vector geography for painted basemaps: coastline (land) and lake polygons
   traced from the image by tools/build-map-mask.mjs. Coordinates are image
   percentages, the same space as POI x/y.

   Keyed by imageSrc, not map id: every Midlands sub-map shares fullmap.png and
   so shares one coastline. Fetched once, lazily, and cached. A failure here
   must never break the map: getMapGeo() stays null and every consumer draws
   exactly what it drew before this existed. */

const GEO_FILES = {
  'assets/maps/fullmap.png': 'data/maps/midlands-geo.json',
};

const CACHE = new Map(); // imageSrc -> geo | null
const PENDING = new Map(); // imageSrc -> Promise

export function hasMapGeo(imageSrc) {
  return Object.prototype.hasOwnProperty.call(GEO_FILES, imageSrc || '');
}

export function getMapGeo(imageSrc) {
  return CACHE.get(imageSrc) || null;
}

export function loadMapGeo(imageSrc) {
  if (!hasMapGeo(imageSrc)) return Promise.resolve(null);
  if (CACHE.has(imageSrc)) return Promise.resolve(CACHE.get(imageSrc));
  if (PENDING.has(imageSrc)) return PENDING.get(imageSrc);
  const href = new URL(`../../../${GEO_FILES[imageSrc]}`, import.meta.url).href;
  const p = fetch(href)
    .then(r => (r.ok ? r.json() : null))
    .then(geo => (geo && Array.isArray(geo.land) && geo.land.length ? geo : null))
    .catch(() => null)
    .then(geo => { CACHE.set(imageSrc, geo); PENDING.delete(imageSrc); return geo; });
  PENDING.set(imageSrc, p);
  return p;
}

function inRing(x, y, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** 'sea' | 'lake' | 'land', or null when this basemap has no geo layer. */
export function terrainAt(geo, x, y) {
  if (!geo || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (!geo.land.some(l => inRing(x, y, l.ring))) return 'sea';
  if ((geo.lakes || []).some(l => inRing(x, y, l.ring))) return 'lake';
  return 'land';
}

const ringD = ring => `M${ring.map(([x, y]) => `${x} ${y}`).join('L')}Z`;

/** SVG path data for every land polygon, for a userSpaceOnUse clipPath in a
    0–100 viewBox. Lakes are left inside the land: a province owns its lakes. */
export function landPathD(geo) {
  return geo && Array.isArray(geo.land) ? geo.land.map(l => ringD(l.ring)).join('') : '';
}
