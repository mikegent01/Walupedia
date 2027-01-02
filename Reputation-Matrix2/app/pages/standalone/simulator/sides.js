// ===== SIDES: names, colours, relationships and starting zones for any number of armies =====

const SIDE_MARKS = ['#3b82f6', '#ef4444', '#22c55e', '#facc15', '#a855f7', '#f97316', '#22d3ee', '#f472b6'];

// 0 -> A, 25 -> Z, 26 -> AA
function sideId(i) { return (i >= 26 ? sideId(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26); }

function sideMark(i) {
    if (i < SIDE_MARKS.length) return SIDE_MARKS[i];
    const hue = i * 137.5 % 360, light = i % 2 ? 0.72 : 0.5;
    const part = n => {
        const k = (n + hue / 30) % 12, v = light - 0.75 * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(v * 255).toString(16).padStart(2, '0');
    };
    return '#' + part(0) + part(8) + part(4);
}

// Relationships are 'rival' (the default), 'neutral' or 'friendly', stored once per pair.
function pairKey(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }

const zoneGap = (z, x, y) => Math.max(z.x1 - x, 0, x - z.x2) + Math.max(z.y1 - y, 0, y - z.y2);
const zoneCache = new Map();

// Starting zones for n sides, or null if the map has no room. Two sides use the
// map's own zones; more are spread out to sit as far from each other as possible.
function layoutZones(map, n) {
    if (n <= 2) return [map.sideAZone, map.sideBZone];
    const key = `${map.id}:${n}`;
    if (!zoneCache.has(key)) zoneCache.set(key, findZones(map, n));
    return zoneCache.get(key);
}

function findZones(map, n) {
    const { width: W, height: H } = map;
    for (let area = Math.min(80, W * H * 0.36 / n); area >= 9; area *= 0.8) {
        const spots = zoneSpots(map, area);
        const picks = spots.length >= n && spreadOut(spots, n);
        if (!picks) continue;
        // Keep A and B near the corners of the map they normally start in.
        const order = [map.sideAZone, map.sideBZone].map(z => {
            const x = (z.x1 + z.x2) / 2, y = (z.y1 + z.y2) / 2;
            picks.sort((a, b) => Math.abs(a.cx - x) + Math.abs(a.cy - y) - Math.abs(b.cx - x) - Math.abs(b.cy - y));
            return picks.shift();
        });
        return [...order, ...picks].map(({ x1, x2, y1, y2 }) => ({ x1, x2, y1, y2 }));
    }
    return null;
}

// Every rectangle of about this area that is mostly ground an army can stand on.
function zoneSpots(map, area) {
    const { width: W, height: H } = map, spots = [], shapes = new Set();
    for (const ratio of [W / H, 1, H / W]) {
        const h = Math.max(3, Math.min(H, Math.round(Math.sqrt(area / ratio))));
        shapes.add(`${Math.max(3, Math.min(W, Math.round(area / h)))},${h}`);
    }
    for (const shape of shapes) {
        const [w, h] = shape.split(',').map(Number);
        for (let y1 = 0; y1 + h <= H; y1++) for (let x1 = 0; x1 + w <= W; x1++) {
            // Every other position is plenty, as long as both map edges are included.
            if (x1 % 2 && x1 + w < W || y1 % 2 && y1 + h < H) continue;
            let usable = 0;
            for (let y = y1; y < y1 + h; y++) for (let x = x1; x < x1 + w; x++) if (!'wlv'.includes(map.terrain[y][x])) usable++;
            if (usable >= Math.max(8, w * h * 0.6)) spots.push({ x1, y1, x2: x1 + w - 1, y2: y1 + h - 1, cx: x1 + (w - 1) / 2, cy: y1 + (h - 1) / 2 });
        }
    }
    return spots;
}

function spreadOut(spots, n) {
    const far = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
    const clear = (a, b) => Math.max(a.x1 - b.x2, b.x1 - a.x2) > 2 || Math.max(a.y1 - b.y2, b.y1 - a.y2) > 2;
    const nearest = (s, list, floor = 0) => {   // -1 = touching, or no better than floor
        let d = Infinity;
        for (const o of list) {
            d = Math.min(d, far(s, o));
            if (d <= floor || !clear(s, o)) return -1;
        }
        return d;
    };
    const bestFor = list => {
        let best = null, score = 0;
        for (const s of spots) { const d = nearest(s, list, score); if (d > score) { score = d; best = s; } }
        return best;
    };
    let result = null, resultScore = -Infinity;
    for (let t = 0; t < 12; t++) {
        const picks = [spots[Math.floor(t * (spots.length - 1) / 11)]];
        while (picks.length < n) { const s = bestFor(picks); if (!s) break; picks.push(s); }
        if (picks.length < n) continue;
        for (let round = 0; round < 3; round++) for (let i = 0; i < n; i++) {
            const rest = picks.filter((_, j) => j !== i), s = bestFor(rest);
            if (s && nearest(s, rest) > nearest(picks[i], rest)) picks[i] = s;
        }
        // Far apart, and nobody much closer to a neighbour than the others are.
        const gaps = picks.map((p, i) => nearest(p, picks.filter((_, j) => j !== i)));
        const score = Math.min(...gaps) * 2 - Math.max(...gaps);
        if (score > resultScore) { resultScore = score; result = picks; }
    }
    return result && [...result];
}

if (typeof module !== 'undefined' && module.exports) module.exports = { sideId, sideMark, pairKey, layoutZones };
