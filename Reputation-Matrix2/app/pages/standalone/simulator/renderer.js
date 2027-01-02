// ===== BATTLE RENDERER: draws the battlefield on one canvas (needs sprites.js) =====
// All drawing is in device pixels; this.T is the size of one tile in device pixels.
// this.top is a see-through strip above row 0, so tall units there keep their heads and HP bars.

// Sprite keys can be species-qualified ('toad:cavalry'); role rules only care about the role.
const bareRole = key => String(key || '').split(':').pop();

class BattleRenderer {
    constructor(container, opts = {}) {
        this.container = container;
        this.opts = opts;
        this.map = opts.map || {};
        const rows = this.rows = this.map.terrain || [];
        this.w = this.map.width || Math.max(1, ...rows.map(r => r.length));
        this.h = this.map.height || rows.length || 1;
        // opts.sides: [{ id, color (army), mark (ring, front line and zone), zone }]
        this.sides = opts.sides || [];
        this.marks = {}; this.colors = {}; this.facing = {};
        const mid = z => z.x1 + z.x2, zones = this.sides.map(s => s.zone).filter(Boolean);
        this.sides.forEach((s, i) => {
            this.marks[s.id] = s.mark;
            this.colors[s.id] = s.color || s.mark;
            // Look toward the other armies: left or right of their average position.
            const lean = s.zone ? zones.reduce((t, z) => t + mid(z), 0) / zones.length - mid(s.zone) : 0;
            this.facing[s.id] = lean > 0 || (lean === 0 && i === 0) ? 1 : -1;
        });
        this.relation = () => 'rival';
        // Territory tint needs distinct colours, so look-alike armies fall back to the side colours.
        const rgb = this.sides.map(s => SPRITES.rgb(this.colors[s.id]));
        const alike = rgb.some((a, i) => rgb.some((b, j) => j > i && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 90));
        this.tintRGB = alike ? this.sides.map(s => SPRITES.rgb(s.mark)) : rgb;
        this.views = new Map();      // unit id -> what is currently on screen
        this.fx = [];                // short-lived effects
        this.decals = [];            // corpses, wrecks and craters
        this.pieces = { camps: [], tents: [], bridges: [] };
        this.weather = 'clear';
        this.turn = 0;
        this.placing = true;
        this.anim = null;
        this.cache = new Map();      // rings and badges for the current tile size
        this.calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

        const cv = this.canvas = document.createElement('canvas');
        cv.style.cssText = 'display:block;margin:0 auto;';
        container.appendChild(cv);
        this.ctx = cv.getContext('2d');
        this._onMove = e => this._hover(e);
        this._onLeave = e => { this.hoverCell = null; this._setHover(null, e); };
        this._onClick = e => { const c = this._cellAt(e); if (c && this.opts.onCellClick) this.opts.onCellClick(c.x, c.y); };
        cv.addEventListener('mousemove', this._onMove);
        cv.addEventListener('mouseleave', this._onLeave);
        cv.addEventListener('click', this._onClick);
        this._onResize = () => this._resize();
        if (typeof ResizeObserver === 'function') (this.observer = new ResizeObserver(this._onResize)).observe(container);
        window.addEventListener('resize', this._onResize);
        this._resize();
        const loop = () => { this.raf = requestAnimationFrame(loop); this._tick(); };
        this.raf = requestAnimationFrame(loop);
    }

    // ===== PUBLIC API =====
    setUnits(units) {
        const old = this.views;
        this.views = new Map();
        this.anim = null; this.fx = []; this.decals = []; this.placing = true;
        this.field = null; this.front = []; this.weather = 'clear';
        this.pieces = { camps: [], tents: [], bridges: [] };
        (units || []).forEach((u, i) => {
            if (u.alive === false) return;
            const v = this._view(u, old.get(u.id ?? i));
            v.path = [{ x: u.x, y: u.y }];
            this.views.set(u.id ?? i, v);
        });
        this.dirty = true;
    }

    update(engine, { turnMs = 600 } = {}) {
        if (this.dead || !engine) return;
        this._finishTurn();
        this.placing = false; this.dirty = true; this.turn++;
        const now = performance.now(), dur = Math.max(40, turnMs * 0.8), end = now + dur;
        const state = engine.state || {}, next = new Map();
        for (const u of state.battleUnits || []) {
            const prev = this.views.get(u.id);
            if (u.alive === false && !prev) continue;
            const v = this._view(u, prev), last = prev && prev.path[prev.path.length - 1];
            const walked = (u.turnPath || []).filter(p => p && isFinite(p.x) && isFinite(p.y)).map(p => ({ x: p.x, y: p.y }));
            const tail = walked[walked.length - 1];
            if (!tail && last) walked.push(last);
            if (!tail || tail.x !== u.x || tail.y !== u.y) walked.push({ x: u.x, y: u.y });
            v.path = walked;
            v.hp0 = prev ? prev.hp : v.hp;
            if (u.downed && !(prev && prev.downed)) { v.downed = false; v.downAt = end; }
            if (u.alive === false) v.deadAt = end;
            next.set(u.id, v);
        }
        this.views = next;
        this.anim = { t0: now, dur, end };
        this._queueEvents(engine.turnEvents || [], now, dur);

        const copy = a => (a || []).map(o => ({ x: o.x, y: o.y, side: o.side }));
        this.pieces = { camps: copy(engine.camps), tents: copy(engine.tents), bridges: copy(engine.bridges) };
        const spans = new Set(this.pieces.bridges.map(b => b.x + ',' + b.y));
        for (const b of this.pieces.bridges) b.key = this._bridgeKey(b.x, b.y, spans);
        this.weather = engine.weather || state.weather || 'clear';
        if (engine.relation) this.relation = (a, b) => engine.relation(a, b);
        this._setControl(engine.control);
        this.decals = this.decals.filter(d => this.turn - d.turn < 26).slice(-40);
    }

    destroy() {
        this.dead = true;
        cancelAnimationFrame(this.raf);
        if (this.observer) this.observer.disconnect();
        window.removeEventListener('resize', this._onResize);
        this.canvas.removeEventListener('mousemove', this._onMove);
        this.canvas.removeEventListener('mouseleave', this._onLeave);
        this.canvas.removeEventListener('click', this._onClick);
        this.canvas.remove();
    }

    static drawMiniMap(canvas, map) {
        const ctx = canvas.getContext('2d'), rows = (map && map.terrain) || [];
        const w = (map && map.width) || Math.max(1, ...rows.map(r => r.length)), h = (map && map.height) || rows.length || 1;
        const s = Math.min(canvas.width / w, canvas.height / h), ox = (canvas.width - w * s) / 2, oy = (canvas.height - h * s) / 2;
        const at = (x, y) => SPRITES.BASE[(rows[y] || '')[x]] ? rows[y][x] : 'g';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const t = at(x, y), X = Math.floor(ox + x * s), Y = Math.floor(oy + y * s);
            ctx.fillStyle = SPRITES.BASE[t];
            ctx.fillRect(X, Y, Math.ceil(s), Math.ceil(s));
            if ('nfcm'.includes(t)) {            // raised tiles: lit top, dark foot
                ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(X, Y, Math.ceil(s), Math.max(1, s * .25));
                ctx.fillStyle = 'rgba(10,5,30,.35)'; ctx.fillRect(X, Math.floor(Y + s * .7), Math.ceil(s), Math.ceil(s * .3));
            }
        }
    }

    // ===== SNAPSHOT HELPERS =====
    _view(u, prev) {
        const role = this._spriteKey(u), naval = BattleRenderer.SHIPS.has(u.role);
        return {
            id: u.id, role, naval, side: u.side, hero: !!u.isHero, summon: !!u.isSummon,
            fly: bareRole(role) === 'flying' || u.movement === 'flying', badge: (u.isHero || u.isSummon) && u.sprite,
            hp: u.hp ?? 1, hp0: u.hp ?? 1, maxHp: u.maxHp || u.hp || 1, downed: !!u.downed, stealthed: !!u.stealthed,
            embarked: !!u.embarked && !naval, fortified: !!u.isFortified, retreating: !!u.isRetreating, lastStand: !!u.isLastStand,
            stars: Math.min(3, u.veteranLevel || 0), phase: this._hash(u.x, u.y, 7) * 6.28,
            face: prev ? prev.face : this.facing[u.side] || 1, cx: prev ? prev.cx : u.x, cy: prev ? prev.cy : u.y
        };
    }
    // The sprite for a unit: the species of its army (`toad:infantry`) when the
    // army has one, otherwise the shared generic soldier.
    _spriteKey(u) {
        const known = SPRITES.has(u.role) && !(u.isSummon && !BattleRenderer.SHIPS.has(u.role));
        const key = known ? u.role
            : u.isSummon ? 'summon'
            : u.isHero ? 'hero'
            : u.movement === 'swimming' ? 'swimming' : u.movement === 'naval' ? 'warship' : 'infantry';
        return u.look && !u.isHero && SPRITES.supports && SPRITES.supports(u.look, key) ? u.look + ':' + key : key;
    }
    // Skip whatever is left of the previous turn so the new one starts from the true positions.
    _finishTurn() {
        if (!this.anim) return;
        for (const v of [...this.views.values()]) {
            const p = v.path[v.path.length - 1];
            v.cx = p.x; v.cy = p.y;
            if (v.path.length > 1) this._turnTo(v, p.x - v.path[v.path.length - 2].x);
            if (v.deadAt) this._die(v);
            if (v.downAt) v.downed = true;
        }
        this.anim = null;
    }
    _turnTo(v, dx) { if (Math.abs(dx) > 0.01) v.face = dx > 0 ? 1 : -1; }
    _die(v) {
        this.views.delete(v.id);
        if (!v.fled && !v.summon) this.decals.push({ kind: v.naval || this._wet(v.cx, v.cy) ? 'wreck' : 'corpse', x: v.cx, y: v.cy, turn: this.turn, v });
    }

    // Spread the turn's events over the second part of the animation, in order.
    _queueEvents(events, now, dur) {
        const n = events.length, landed = new Map(), totals = new Map();
        this.pace = dur < 200 ? .55 : 1;                                     // shorter effects when turns fly by
        const hasDamage = events.some(e => e.type === 'damage'), life = Math.max(420, Math.min(950, dur * 1.1));
        events.forEach((e, i) => {
            let t = now + dur * (0.3 + 0.5 * i / Math.max(1, n));
            const v = this.views.get(e.unitId), x = e.x ?? (v && v.path[v.path.length - 1].x) ?? 0, y = e.y ?? (v && v.path[v.path.length - 1].y) ?? 0;
            if (e.type === 'projectile') {
                const fly = Math.min(420, dur * 0.3);
                this._fx({ type: 'shot', kind: e.kind || 'arrow', t, life: fly, x: e.fromX, y: e.fromY, tx: e.toX, ty: e.toY });
                if (e.kind === 'cannonball' || e.kind === 'bullet') this._fx({ type: 'smoke', t, life: 480, x: e.fromX, y: e.fromY, big: e.kind === 'cannonball' ? 1 : .5, dir: Math.atan2(e.toY - e.fromY, e.toX - e.fromX) });
                landed.set(e.toX + ',' + e.toY, t + fly);
                const wet = this._wet(e.toX, e.toY), type = e.kind === 'cannonball' ? (wet ? 'splash' : 'boom') : e.kind === 'fire' ? 'boom' : e.kind === 'magic' ? 'burst' : 'hit';
                this._fx({ type, t: t + fly, life: type === 'hit' ? 180 : 460, x: e.toX, y: e.toY, crater: type === 'boom' && e.kind === 'cannonball' });
                return;
            }
            // Results wait for the shot that caused them.
            if (e.type !== 'attack') t = Math.min(now + dur, Math.max(t, landed.get(x + ',' + y) || 0));
            if (e.type === 'attack' && v) {
                const p = v.path[v.path.length - 1], d = Math.hypot(x - p.x, y - p.y);
                v.lunge = { t, dx: d ? (x - p.x) / d : 0, dy: d ? (y - p.y) / d : 0 };
            }
            if (e.type === 'ability') this._fx({ type: 'burst', t, life: 480, x, y, gold: true });
            if (e.type === 'damage') { if (v) v.hitAt = t; this._fx({ type: 'hit', t, life: 180, x, y }); }
            if (e.amount && (e.type === 'damage' || e.type === 'heal' || (e.type === 'attack' && !hasDamage))) {
                // One number per target and turn: later hits add to it, so numbers do not pile up.
                const heal = e.type === 'heal', key = heal + ',' + x + ',' + y, sum = totals.get(key);
                if (sum) { sum.amount += Math.abs(e.amount); sum.crit = sum.crit || !!e.isCrit; }
                else { const f = { type: 'text', t, life, x, y, amount: Math.abs(e.amount), crit: !!e.isCrit, heal, off: heal ? .25 : 0 }; totals.set(key, f); this._fx(f); }
            }
            if (e.type === 'heal') this._fx({ type: 'heal', t, life: 600, x, y });
            if (v && e.type === 'downed' && v.downAt) v.downAt = t;
            if (v && (e.type === 'death' || e.type === 'fled') && v.deadAt) { v.deadAt = t; v.fled = e.type === 'fled'; }
        });
    }
    _fx(f) { if (f.type !== 'shot') f.life *= this.pace; this.fx.push(f); if (this.fx.length > 180) this.fx.shift(); }

    // ===== SIZE AND INPUT =====
    _resize() {
        if (this.dead) return;
        const cs = getComputedStyle(this.container), dpr = this.dpr = Math.min(3, window.devicePixelRatio || 1);
        const room = this.container.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
        const css = room > 0 ? Math.min(32, room / this.w) : 32, T = Math.max(4, Math.floor(css * dpr));
        if (T === this.T && dpr === this.builtDpr) return;
        this.T = T; this.builtDpr = dpr;
        this.canvas.width = this.w * T; this.canvas.height = this.h * T + (this.top = Math.round(T * .55));
        this.canvas.style.width = this.w * T / dpr + 'px';
        this.canvas.style.height = this.canvas.height / dpr + 'px';
        this.cache.clear();
        this.dirty = true;
        this._buildGround();
    }
    _cellAt(e) {
        const r = this.canvas.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        const fx = (e.clientX - r.left) / r.width * this.w, fy = ((e.clientY - r.top) / r.height * this.canvas.height - this.top) / this.T, x = Math.floor(fx), y = Math.floor(fy);
        return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : { x, y, fx, fy };
    }
    _hover(e) {
        const c = this.hoverCell = this._cellAt(e);
        let best = null, bestD = 0.75;
        if (c) for (const v of this.views.values()) {
            const d = Math.hypot(v.cx + .5 - c.fx, v.cy + .45 - c.fy);
            if (d < bestD) { bestD = d; best = v.id ?? null; }
        }
        this._setHover(best, e);
        this.dirty = true;
    }
    _setHover(id, e) {
        if (id === null && (this.hoverId ?? null) === null) return;
        this.hoverId = id;
        if (this.opts.onUnitHover) this.opts.onUnitHover(id, e);
    }

    // ===== STATIC GROUND =====
    _at(x, y) {
        x = Math.max(0, Math.min(this.w - 1, x)); y = Math.max(0, Math.min(this.h - 1, y));
        const t = (this.rows[y] || '')[x];
        return SPRITES.BASE[t] ? t : 'g';
    }
    _wet(x, y) { return this._at(Math.round(x), Math.round(y)) === 'w' && !this.pieces.bridges.some(b => b.x === x && b.y === y); }
    _hash(x, y, k = 0) {
        let n = Math.imul((x | 0) + 37, 374761393) ^ Math.imul((y | 0) + 91, 668265263) ^ Math.imul(k + 13, 2147483647 ^ 0x5bd1e995);
        n = Math.imul(n ^ (n >>> 13), 1274126177); n = Math.imul(n ^ (n >>> 16), 0x5bd1e995); n ^= n >>> 15;
        return (n >>> 0) / 4294967296;
    }
    _noise(x, y, k) {
        const ix = Math.floor(x), iy = Math.floor(y), s = t => t * t * (3 - 2 * t), fx = s(x - ix), fy = s(y - iy), h = (a, b) => this._hash(ix + a, iy + b, k);
        return (h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fy) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fy;
    }
    // Direction and rails for a bridge tile; spans holds extra bridges built during the battle.
    _bridgeKey(x, y, spans = new Set()) {
        const isB = (a, b) => a >= 0 && b >= 0 && a < this.w && b < this.h && (this._at(a, b) === 'b' || spans.has(a + ',' + b));
        const liquid = (a, b) => 'wlvp'.includes(this._at(a, b)) && !spans.has(a + ',' + b);
        const run = (dx, dy) => { let n = 1; while (isB(x + dx * n, y + dy * n)) n++; return [n, liquid(x + dx * n, y + dy * n)]; };
        const [L, lw] = run(-1, 0), [R, rw] = run(1, 0), [U, uw] = run(0, -1), [D, dw] = run(0, 1);
        const vert = uw && dw ? 0 : lw && rw ? 1 : U + D > L + R ? 1 : 0;
        const rail = (a, b) => !isB(a, b) && liquid(a, b) ? 1 : 0;
        return 'bridge:' + vert + (vert ? `:${rail(x - 1, y)}:${rail(x + 1, y)}` : `:${rail(x, y - 1)}:${rail(x, y + 1)}`);
    }
    // Which natural ground lies under buildings and bridges: taken from the neighbours.
    _groundLetters() {
        const g = [], natural = 'vlwpsgfnr';
        for (let y = 0; y < this.h; y++) g.push(Array.from({ length: this.w }, (_, x) => natural.includes(this._at(x, y)) ? this._at(x, y) : ''));
        for (let pass = 0; pass < 40 && g.some(r => r.includes('')); pass++) {
            const src = g.map(r => r.slice());
            for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!src[y][x]) {
                const votes = {}, bridge = this._at(x, y) === 'b';
                for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const t = (src[y + j] || [])[x + i]; if (t) votes[t] = (votes[t] || 0) + (bridge && 'vlwp'.includes(t) ? 9 : 1); }
                g[y][x] = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] || '';
            }
        }
        return g.map(r => r.map(t => t || 'g'));
    }
    async _buildGround() {
        const T = this.T, { w, h } = this, token = this.buildToken = {}, jobs = [], sprites = new Map();
        const want = (key, px = T) => { if (!sprites.has(key)) { sprites.set(key, null); jobs.push(SPRITES.load(key, '', px).then(cv => sprites.set(key, cv))); } return key; };
        const ground = this._groundLetters(), order = 'vlwpsgfnr', present = [...order].filter(t => ground.some(r => r.includes(t)));
        const tileKey = (t, x, y) => want(`tile:${t}:${Math.floor(this._hash(x, y) * SPRITES.tile[t].length)}`);
        const near = (t, x, y) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if ((ground[y + j] || [])[x + i] === t) return true; return false; };

        // Plan everything first so all sprites load together.
        const layers = present.map((t, i) => { const a = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!i || near(t, x, y)) a.push([tileKey(t, x, y), x, y]); return a; });
        const floors = [], tall = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const t = this._at(x, y), q = k => this._hash(x, y, k);
            if (t === 'c' || t === 'm') {
                const open = (a, b) => a >= 0 && b >= 0 && a < w && b < h && this._at(a, b) !== t;
                const mask = (open(x, y - 1) ? 1 : 0) | (open(x + 1, y) ? 2 : 0) | (open(x, y + 1) ? 4 : 0) | (open(x - 1, y) ? 8 : 0);
                floors.push([tileKey(t, x, y), x, y, mask && want(`wall:${t}:${mask}`), mask]);
            } else if (t === 'b') floors.push([want(this._bridgeKey(x, y)), x, y]);
            else if (t === 'n') tall.push([want('mount' + Math.floor(q(1) * 3), Math.round(T * 1.5)), x + .5 + (q(2) - .5) * .25, y + 1 + (q(3) - .5) * .12, 1.25 + q(4) * .25]);
            else if (t === 'f') for (const k of [0, 1]) tall.push([want('tree' + Math.floor(q(5 + k) * 4), Math.round(T * 1.5)), x + (k ? .72 : .28) + (q(7 + k) - .5) * .2, y + (k ? .98 : .6) + (q(9 + k) - .5) * .12, .85 + q(11 + k) * .22]);
        }
        tall.sort((a, b) => a[2] - b[2]);
        await Promise.all(jobs);
        if (this.dead || this.buildToken !== token) return;

        const mk = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
        const out = mk(w * T, h * T), ctx = out.getContext('2d'), tmp = mk(w * T, h * T), tc = tmp.getContext('2d');
        const put = (c, key, x, y) => {
            const cv = sprites.get(key);
            if (!cv) return;
            if (/^tile:[^cmb]/.test(key) && this._hash(x, y, 30) < .5) { c.save(); c.translate((x + 1) * T, y * T); c.scale(-1, 1); c.drawImage(cv, 0, 0); c.restore(); } else c.drawImage(cv, x * T, y * T);
        };
        const { masks, edge, foam, shade } = this._masks(ground, present, order);
        layers.forEach((tiles, i) => {
            if (!i) return tiles.forEach(a => put(ctx, ...a));
            tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, tmp.width, tmp.height);
            tiles.forEach(a => put(tc, ...a));
            tc.globalCompositeOperation = 'destination-in'; tc.drawImage(masks[i], 0, 0, tmp.width, tmp.height);
            ctx.drawImage(tmp, 0, 0);
        });
        ctx.drawImage(shade, 0, 0, out.width, out.height);
        ctx.drawImage(edge, 0, 0, out.width, out.height);

        ctx.fillStyle = 'rgba(20,10,40,.28)';                                 // cast shadows, away from the top-left light
        for (const f of floors) if (f[4]) { const [, x, y, , m] = f; if (m & 4) ctx.fillRect(x * T, (y + 1) * T, T * 1.15, T * .22); if (m & 2) ctx.fillRect((x + 1) * T, y * T + T * .15, T * .2, T); }
        for (const [key, x, y] of floors) put(ctx, key, x, y);
        for (const [, x, y, wall] of floors) if (wall) put(ctx, wall, x, y);
        for (const [key, x, y, size] of tall) {
            const S = size * T, cv = sprites.get(key), mount = key[0] === 'm';
            ctx.fillStyle = 'rgba(15,15,35,.25)'; ctx.beginPath();
            ctx.ellipse((x + .1) * T, y * T - S * .07, S * (mount ? .46 : .32), S * .12, 0, 0, 7); ctx.fill();
            if (cv) ctx.drawImage(cv, x * T - S / 2, y * T - S * .97, S, S);
        }
        const fc = foam.getContext('2d'), m = foam.width / w;                  // the animated surf must not run over buildings or bridges
        for (const [, x, y] of floors) fc.clearRect(x * m, y * m, m, m);
        this.ground = out; this.foam = foam; this.dirty = true;
        this.ripples = []; this.bubbles = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const t = this._at(x, y), q = this._hash(x, y, 20);
            if (t === 'w' && q < .5) this.ripples.push([x + this._hash(x, y, 21) * .6, y + .2 + this._hash(x, y, 22) * .6, Math.floor(q * 12)]);
            if (t === 'l' && q < .6) this.bubbles.push([x + .2 + this._hash(x, y, 21) * .6, y + .2 + this._hash(x, y, 22) * .6, q * 10]);
        }
    }
    // Blend masks: the share of each ground letter is interpolated between tile centres and warped by noise,
    // so borders become smooth, uneven curves instead of a grid.
    _masks(ground, present, order) {
        const { w, h } = this, M = 20, W = w * M, H = h * M, N = present.length;
        const mk = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; };
        const img = (a, b) => new ImageData(a, b), toCanvas = d => { const c = mk(d.width, d.height); c.getContext('2d').putImageData(d, 0, 0); return c; };
        const data = present.map(() => img(W, H)), edge = img(W, H), foam = img(W, H), shade = img(w * 4, h * 4);
        const rank = ground.map(r => r.map(t => present.indexOf(t))), iw = present.indexOf('w'), il = present.indexOf('l'), iv = present.indexOf('v');
        const liquid = present.map(t => 'vlw'.includes(t)), cum = new Float32Array(N + 1);
        const step = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
        const cl = (v, m) => v < 0 ? 0 : v > m ? m : v;
        const px = (d, o, r, g, b, a) => { if (a * 255 > d[o + 3]) { d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a * 255; } };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const u = x / M, v = y / M;
            const gx = u - .5 + (this._noise(u * 1.1, v * 1.1, 1) - .5) * .5 + (this._noise(u * 3, v * 3, 3) - .5) * .16, gy = v - .5 + (this._noise(u * 1.1, v * 1.1, 2) - .5) * .5 + (this._noise(u * 3, v * 3, 4) - .5) * .16;
            const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy, x0 = cl(ix, w - 1), x1 = cl(ix + 1, w - 1), y0 = cl(iy, h - 1), y1 = cl(iy + 1, h - 1);
            cum.fill(0);
            cum[rank[y0][x0]] += (1 - fx) * (1 - fy); cum[rank[y0][x1]] += fx * (1 - fy); cum[rank[y1][x0]] += (1 - fx) * fy; cum[rank[y1][x1]] += fx * fy;
            const sw = iw < 0 ? 0 : cum[iw], sl = il < 0 ? 0 : cum[il], sv = iv < 0 ? 0 : cum[iv], o = (y * W + x) * 4;
            let wet = 0;
            for (let i = 0; i < N; i++) if (liquid[i]) wet += cum[i];
            for (let i = N - 2; i >= 0; i--) cum[i] += cum[i + 1];
            const e = wet > .03 ? .035 : .16;
            for (let i = 1; i < N; i++) data[i].data[o + 3] = 255 * step(.5 - e, .5 + e, cum[i]);
            const E = edge.data;
            if (sw > .2 && sw < .999) {
                if (sw < .5) px(E, o, 226, 196, 128, .9 * step(.24, .34, sw));                        // wet beach on the land side
                else { px(E, o, 126, 214, 236, .75 * (1 - step(.56, .84, sw))); px(E, o, 255, 255, 255, .95 * (1 - step(.535, .575, sw))); }
                foam.data.set([255, 255, 255, 230 * step(.6, .66, sw) * (1 - step(.68, .74, sw))], o);
            }
            if (sl > .2 && sl < .999) { if (sl < .5) px(E, o, 52, 26, 30, .85 * step(.24, .4, sl)); else px(E, o, 255, 222, 92, .95 * (1 - step(.54, .74, sl))); }
            if (sv > .2 && sv < .999) { if (sv < .5) px(E, o, 40, 26, 60, .7 * step(.3, .48, sv)); else px(E, o, 150, 104, 232, .8 * (1 - step(.52, .8, sv))); }
        }
        // Large soft light/dark patches, and deeper water away from the shore.
        for (let y = 0; y < h * 4; y++) for (let x = 0; x < w * 4; x++) {
            const u = x / 4, v = y / 4, n = this._noise(u / 3.2, v / 3.2, 9) - .5, o = (y * w * 4 + x) * 4, cx = Math.floor(u), cy = Math.floor(v);
            let dark = Math.max(0, -n * .26);
            if (iw >= 0 && ground[cy][cx] === 'w') {
                let d = 4;
                for (let j = -3; j < 4; j++) for (let i = -3; i < 4; i++) { const t = (ground[cy + j] || [])[cx + i]; if (t && t !== 'w') d = Math.min(d, Math.hypot(Math.max(0, Math.abs(cx + i + .5 - u) - .5), Math.max(0, Math.abs(cy + j + .5 - v) - .5))); }
                dark += .3 * step(.6, 3.6, d);
            }
            shade.data.set(dark > 0 ? [8, 16, 66, dark * 255] : [255, 250, 200, n * .26 * 255], o);
        }
        return { masks: data.map(toCanvas), edge: toCanvas(edge), foam: toCanvas(foam), shade: toCanvas(shade) };
    }

    // ===== TERRITORY AND FRONT LINE =====
    // control[side][y][x] = that side's grip (0..1), null on open water.
    _setControl(control) {
        const n = this.w * this.h, ids = this.sides.map(s => s.id);
        if (!control || !ids.every(id => Array.isArray(control[id]))) { this.field = null; this.front = []; return; }
        const land = new Uint8Array(n);
        const raw = ids.map(id => Float32Array.from({ length: n }, (_, i) => {
            const v = (control[id][(i / this.w) | 0] || [])[i % this.w];
            if (typeof v !== 'number' || !isFinite(v)) return 0;
            land[i] = 1;
            return Math.max(0, Math.min(1, v));
        }));
        const firm = Uint8Array.from({ length: n }, (_, i) => this._lead(raw, i).margin > .04 ? 1 : 0);
        // Spread every side into unclaimed tiles, then smooth, so borders are calm lines in no man's land.
        const at = (a, x, y) => a[Math.max(0, Math.min(this.h - 1, y)) * this.w + Math.max(0, Math.min(this.w - 1, x))];
        const fields = raw.map(r => {
            let f = r;
            for (let pass = 0; pass < 26; pass++) {
                const g = new Float32Array(n), smooth = pass >= 24;
                for (let i = 0; i < n; i++) {
                    const x = i % this.w, y = (i / this.w) | 0;
                    if (!smooth && firm[i]) { g[i] = r[i]; continue; }
                    const avg = (at(f, x - 1, y) + at(f, x + 1, y) + at(f, x, y - 1) + at(f, x, y + 1)) / 4;
                    g[i] = smooth ? f[i] * .4 + avg * .6 : avg;
                }
                f = g;
            }
            return f;
        });
        const old = this.field, clip = new Path2D();                          // the line is cut off at the water's edge
        for (let i = 0; i < n; i++) if (land[i]) clip.rect(i % this.w - .01, ((i / this.w) | 0) - .01, 1.02, 1.02);
        const blank = () => raw.map(() => new Float32Array(n)), copy = list => list.map(a => a.slice());
        this.field = { ids, land, clip, raw0: old ? old.raw : blank(), raw1: raw, raw: copy(raw), f0: old ? old.f : fields, f1: fields, f: copy(fields), done: false };
    }
    // Which side leads on tile i, and by how much.
    _lead(list, i) {
        let who = 0, top = -1, next = 0;
        for (let s = 0; s < list.length; s++) { const v = list[s][i]; if (v > top) { next = Math.max(0, top); top = v; who = s; } else if (v > next) next = v; }
        return { who, margin: top - next };
    }
    _stepControl(k) {
        const c = this.field;
        if (!c || c.done) return;
        if (!this.tint) { this.tint = document.createElement('canvas'); this.tint.width = this.w; this.tint.height = this.h; this.tintData = new ImageData(this.w, this.h); }
        const d = this.tintData.data, mix = (out, a, b) => { for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * k; };
        c.ids.forEach((_, s) => { mix(c.f[s], c.f0[s], c.f1[s]); mix(c.raw[s], c.raw0[s], c.raw1[s]); });
        for (let i = 0; i < c.land.length; i++) {
            const { who, margin } = this._lead(c.raw, i), rgb = this.tintRGB[who];
            d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = c.land[i] ? Math.min(1, margin * 1.5) * 40 : 0;
        }
        this.tint.getContext('2d').putImageData(this.tintData, 0, 0);
        this.front = this._contour(c);
        c.done = k >= 1;
    }
    // Marching squares over tile centres, one set of lines per pair of neighbouring sides.
    // Where three territories meet, the borders join at a shared point.
    _contour({ ids, f, land }) {
        const { w, h } = this, pts = new Map(), graphs = new Map(), n = ids.length;
        const id = (x, y) => Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x));
        const owner = Uint8Array.from({ length: w * h }, (_, i) => this._lead(f, i).who);
        const cross = (x0, y0, x1, y1) => {
            const i = id(x0, y0), j = id(x1, y1), p = Math.min(owner[i], owner[j]), q = Math.max(owner[i], owner[j]);
            const key = x0 + ',' + y0 + ',' + x1 + ',' + y1;
            if (!pts.has(key)) { const a = f[p][i] - f[q][i], b = f[p][j] - f[q][j], t = Math.abs(a - b) < 1e-6 ? .5 : Math.max(0, Math.min(1, a / (a - b))); pts.set(key, [x0 + (x1 - x0) * t + .5, y0 + (y1 - y0) * t + .5]); }
            return { key, pair: p * n + q };
        };
        const link = (pair, a, b) => {
            if (!graphs.has(pair)) graphs.set(pair, new Map());
            const links = graphs.get(pair);
            for (const [p, q] of [[a, b], [b, a]]) links.has(p) ? links.get(p).push(q) : links.set(p, [q]);
        };
        for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
            if (land[id(x, y)] + land[id(x + 1, y)] + land[id(x, y + 1)] + land[id(x + 1, y + 1)] < 2) continue;
            const a = owner[id(x, y)], b = owner[id(x + 1, y)], c = owner[id(x + 1, y + 1)], d = owner[id(x, y + 1)], e = [];
            if (a !== b) e.push(cross(x, y, x + 1, y));
            if (b !== c) e.push(cross(x + 1, y, x + 1, y + 1));
            if (d !== c) e.push(cross(x, y + 1, x + 1, y + 1));
            if (a !== d) e.push(cross(x, y, x, y + 1));
            if (!e.length) continue;
            const join = (i, j) => link(e[i].pair, e[i].key, e[j].key);
            if (e.length === 2) join(0, 1);
            else if (e.length === 4 && a === c && b === d) { if (a < b) { join(0, 1); join(2, 3); } else { join(0, 3); join(1, 2); } }
            else {
                const hub = 'hub' + x + ',' + y, at = e.map(c => pts.get(c.key));
                pts.set(hub, [at.reduce((t, p) => t + p[0], 0) / at.length, at.reduce((t, p) => t + p[1], 0) / at.length]);
                e.forEach(c => link(c.pair, c.key, hub));
            }
        }
        const front = [];
        for (const [pair, links] of graphs) {
            const p = Math.floor(pair / n), q = pair % n;
            const made = this._joinLines(links, pts, [ids[p], ids[q]], i => f[p][i] - f[q][i]);
            if (made) front.push({ ...made, pair: [ids[p], ids[q]] });
        }
        return front;
    }
    // Links -> rounded polylines (Chaikin) with ticks on both sides. lead(i) > 0 where `one` holds tile i.
    _joinLines(links, pts, [one, two], lead) {
        const { w, h } = this, val = (x, y) => lead(Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) || 1e-5;
        const seen = new Set(), lines = [];
        const walk = start => {
            const line = [start]; seen.add(start);
            for (let cur = start; ;) { const nxt = links.get(cur).find(k => !seen.has(k)); if (!nxt) break; seen.add(nxt); line.push(nxt); cur = nxt; }
            const closed = line.length > 2 && links.get(line[line.length - 1]).includes(start) && links.get(start).length > 1;
            const joined = line[0].startsWith('hub') || line[line.length - 1].startsWith('hub');
            if (line.length < (closed ? 9 : joined ? 2 : 3)) return; // ignore specks around a lone unit
            let q = line.map(k => pts.get(k));
            for (let n = 0; n < 3; n++) {
                const r = closed ? [] : [q[0]];
                for (let i = 0; i < q.length - (closed ? 0 : 1); i++) { const a = q[i], b = q[(i + 1) % q.length]; r.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); }
                if (!closed) r.push(q[q.length - 1]);
                q = r;
            }
            if (closed) q.push(q[0]);
            lines.push(q);
        };
        for (const [k, l] of links) if (l.length === 1 && !seen.has(k)) walk(k);
        for (const k of links.keys()) if (!seen.has(k)) walk(k);
        // Path + ticks; the field value beside the line says which side each tick belongs to.
        const path = new Path2D(), ticks = { [one]: new Path2D(), [two]: new Path2D() };
        const sample = (x, y) => { x -= .5; y -= .5; const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy; return (val(ix, iy) * (1 - u) + val(ix + 1, iy) * u) * (1 - v) + (val(ix, iy + 1) * (1 - u) + val(ix + 1, iy + 1) * u) * v; };
        for (const q of lines) {
            let left = .2, flip = 0;
            q.forEach(([x, y], i) => {
                if (!i) return path.moveTo(x, y);
                path.lineTo(x, y);
                const [px, py] = q[i - 1], dx = x - px, dy = y - py, len = Math.hypot(dx, dy) || 1e-6;
                for (; left < len; left += .27) {
                    const mx = px + dx * left / len, my = py + dy * left / len, nx = -dy / len, ny = dx / len, sign = sample(mx + nx * .3, my + ny * .3) > sample(mx - nx * .3, my - ny * .3) ? 1 : -1;
                    const side = flip ^= 1, s = side ? sign : -sign, t = ticks[side ? one : two];                  // alternate, so it does not read as a railway
                    t.moveTo(mx + nx * s * .13, my + ny * s * .13); t.lineTo(mx + nx * s * .31, my + ny * s * .31);
                }
                left -= len;
            });
        }
        return lines.length ? { path, ticks } : null;
    }
    _drawFront(ctx) {
        const T = this.T;
        if (!this.field) return;
        for (const { path, ticks, pair } of this.front) {
            ctx.save(); ctx.scale(T, T); ctx.clip(this.field.clip); ctx.lineJoin = ctx.lineCap = 'round';
            const pen = (q, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(q); };
            if (this.relation(...pair) !== 'rival') {        // a quiet border, not a front
                ctx.setLineDash([.3, .3]); pen(path, 'rgba(20,10,10,.45)', .16); pen(path, 'rgba(255,255,255,.75)', .08);
                ctx.restore();
                continue;
            }
            pen(path, 'rgba(20,10,10,.28)', .4);
            for (const s of pair) { pen(ticks[s], '#1b1726', .2); pen(ticks[s], this.marks[s], .12); }
            pen(path, '#8a643f', .32); ctx.setLineDash([.02, .2]); pen(path, '#c39a66', .3); ctx.setLineDash([]); pen(path, '#2a1a14', .15);
            ctx.restore();
        }
    }

    // ===== FRAME =====
    _tick() {
        const now = performance.now();
        if ((Math.min(3, window.devicePixelRatio || 1)) !== this.dpr) this._resize();
        // Idle scenes (waves, bobbing) run at about 30 fps; battle animation runs at full rate.
        if (!this.anim && !this.fx.length && !this.dirty && now - (this.lastDraw || 0) < 30) return;
        this._draw(now);
    }
    _draw(now) {
        const { ctx, T, w, h } = this, W = w * T, H = h * T, sec = now / 1000;
        this.lastDraw = now; this.dirty = false;
        const a = this.anim, k = a ? Math.min(1, (now - a.t0) / a.dur) : 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, W, H + this.top); ctx.translate(0, this.top);
        if (this.ground) ctx.drawImage(this.ground, 0, 0, W, H);
        else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { ctx.fillStyle = SPRITES.BASE[this._at(x, y)]; ctx.fillRect(x * T, y * T, T, T); }
        this._drawLiquids(ctx, sec);
        for (const b of this.pieces.bridges) this._sprite(b.key, '', T, b.x * T, b.y * T);
        this._stepControl(k);
        if (this.field && this.tint) ctx.drawImage(this.tint, 0, 0, W, H);
        const board = draw => { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); draw(); ctx.restore(); };   // keep off the strip above
        board(() => this._drawFront(ctx));
        if (this.placing && this.opts.showZones) this._drawZones(ctx);
        for (const [list, key, size] of [[this.pieces.tents, 'tent', 1.05], [this.pieces.camps, 'camp', 1.35]])
            for (const c of list) { this._shadow(ctx, c.x + .55, c.y + .9, .5, .14); this._sprite(key, this.colors[c.side], Math.round(T * size), (c.x + .5 - size / 2) * T, (c.y + 1.04 - size) * T); }
        for (const d of this.decals) this._drawDecal(ctx, d);

        const list = [...this.views.values()];
        for (const v of list) this._place(v, k, now);
        list.sort((p, q) => (q.downed - p.downed) || p.cy - q.cy);
        for (const v of list) if (this.views.has(v.id) || v.id === undefined) this._drawUnit(ctx, v, k, now);
        this.fx = this.fx.filter(f => now < f.t + f.life);
        for (const f of this.fx) if (now >= f.t) this._drawFx(ctx, f, (now - f.t) / f.life);
        if (this.weather !== 'clear') board(() => this._drawWeather(ctx, W, H, sec));
        if (this.hoverCell) { ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1, T * .06); ctx.strokeRect(this.hoverCell.x * T + 1, this.hoverCell.y * T + 1, T - 2, T - 2); }
        if (a && k >= 1) this._finishTurn();
    }
    _sprite(key, color, px, x, y, flip = 1) {
        const cv = SPRITES.get(key, color, px);
        if (!cv) { this.dirty = true; return; }
        if (flip > 0) return void this.ctx.drawImage(cv, Math.round(x), Math.round(y));
        this.ctx.save(); this.ctx.translate(Math.round(x) + px, Math.round(y)); this.ctx.scale(-1, 1); this.ctx.drawImage(cv, 0, 0); this.ctx.restore();
    }
    _shadow(ctx, x, y, rx, ry, a = .28) { ctx.fillStyle = `rgba(15,10,35,${a})`; ctx.beginPath(); ctx.ellipse(x * this.T, y * this.T, rx * this.T, ry * this.T, 0, 0, 7); ctx.fill(); }

    _drawLiquids(ctx, sec) {
        const T = this.T;
        if (this.ripples && this.ripples.length) {
            ctx.globalAlpha = .45 + .3 * Math.sin(sec * 1.5);
            ctx.drawImage(this.foam, 0, 0, this.w * T, this.h * T);
            ctx.strokeStyle = '#e4f7ff'; ctx.lineWidth = Math.max(1, T * .055); ctx.lineCap = 'round';
            for (let g = 0; g < 6; g++) {                       // six phase groups, one stroke call each
                const q = (sec * .28 + g / 6) % 1, d = q * .5;
                ctx.globalAlpha = .5 * Math.sin(q * Math.PI); ctx.beginPath();
                for (const [x, y, p] of this.ripples) if (p === g) { const X = (x + d) * T, Y = y * T; ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + T * .12, Y - T * .12, X + T * .24, Y); ctx.quadraticCurveTo(X + T * .36, Y + T * .1, X + T * .46, Y); }
                ctx.stroke();
            }
        }
        for (const [x, y, p] of this.bubbles || []) {
            const q = (sec * .4 + p) % 1;
            ctx.globalAlpha = .75 * (1 - q); ctx.fillStyle = '#ffdf6b'; ctx.beginPath(); ctx.arc(x * T, y * T, T * (.04 + .13 * q), 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
    }
    _drawZones(ctx) {
        const T = this.T;
        for (const { id, zone: z, mark: col } of this.sides) {
            if (!z) continue;
            const box = [z.x1 * T + T * .06, z.y1 * T + T * .06, (z.x2 - z.x1 + 1) * T - T * .12, (z.y2 - z.y1 + 1) * T - T * .12];
            ctx.globalAlpha = .13; ctx.fillStyle = col; ctx.fillRect(...box); ctx.globalAlpha = 1;
            ctx.strokeStyle = 'rgba(20,15,40,.7)'; ctx.lineWidth = T * .16; ctx.strokeRect(...box);
            ctx.strokeStyle = col; ctx.lineWidth = T * .09; ctx.strokeRect(...box);
            ctx.font = `bold ${Math.round(T * .8)}px sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.lineWidth = T * .14;
            ctx.strokeStyle = '#1b1726'; ctx.strokeText(id, box[0] + T * .2, box[1] + T * .2); ctx.fillStyle = '#fff'; ctx.fillText(id, box[0] + T * .2, box[1] + T * .2);
        }
    }

    // ===== UNITS =====
    _place(v, k, now) {
        const n = v.path.length - 1, s = Math.min(1, k / .55) * n, i = Math.min(n - 1, Math.floor(s));
        v.moving = n > 0 && s < n;
        if (n > 0) { const p = v.path[i], q = v.path[i + 1]; v.cx = p.x + (q.x - p.x) * (s - i); v.cy = p.y + (q.y - p.y) * (s - i); this._turnTo(v, q.x - p.x); }
        else { v.cx = v.path[0].x; v.cy = v.path[0].y; }
        v.step = s;
        if (v.lunge && now >= v.lunge.t && !v.moving) this._turnTo(v, v.lunge.dx);
        if (v.downAt && now >= v.downAt) { v.downed = true; v.downAt = 0; }
        if (v.deadAt && now >= v.deadAt) this._die(v);
    }
    // Side ring under the feet: the side's colour, with a gold outer ring for heroes. Cached per tile size.
    _ring(v) {
        const key = 'ring' + v.side + v.hero + v.naval, T = this.T;
        if (!this.cache.has(key)) {
            const c = document.createElement('canvas'), x = c.getContext('2d'), rx = T * (v.naval ? .6 : v.hero ? .52 : .43), ry = rx * .42;
            c.width = T * 1.5; c.height = T * .7;
            const oval = (d, col, w, fill) => { x.beginPath(); x.ellipse(c.width / 2, c.height / 2, rx + d, ry + d, 0, 0, 7); if (fill) { x.fillStyle = fill; x.fill(); } if (w) { x.strokeStyle = col; x.lineWidth = w; x.stroke(); } };
            oval(0, '#1b1726', T * (v.hero ? .25 : .17), this.marks[v.side] + '88');
            if (v.hero) oval(T * .055, '#ffcf3f', T * .075);
            oval(v.hero ? -T * .035 : 0, this.marks[v.side], T * .095);
            this.cache.set(key, c);
        }
        return this.cache.get(key);
    }
    _badge(emoji) {
        const key = 'badge' + emoji, T = this.T;
        if (!this.cache.has(key)) {
            const c = document.createElement('canvas'), x = c.getContext('2d'), R = c.width = c.height = Math.ceil(T * .6);
            x.fillStyle = '#fffaf0'; x.strokeStyle = '#1b1726'; x.lineWidth = T * .05;
            x.beginPath(); x.arc(R / 2, R / 2, R * .44, 0, 7); x.fill(); x.stroke();
            x.font = `${Math.round(R * .58)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000';
            x.fillText(emoji, R / 2, R * .55);
            this.cache.set(key, c);
        }
        return this.cache.get(key);
    }
    _drawUnit(ctx, v, k, now) {
        const T = this.T, color = this.colors[v.side], sec = now / 1000;
        const bare = bareRole(v.role);
        const scale = v.naval ? 1.45 : v.hero ? 1.5 : bare === 'siege' || bare === 'cavalry' || bare === 'heavy' ? 1.34 : 1.26;
        let size = Math.round(T * scale * (v.embarked ? .8 : 1)), x = (v.cx + .5) * T, y = (v.cy + 1.03) * T, lift = 0;
        if (v.downed) {                                      // lying on the ground, faded
            ctx.save(); ctx.globalAlpha = .55; ctx.translate(x, y - T * .32); ctx.rotate(v.naval ? .35 * v.face : -Math.PI / 2 * v.face);
            this._sprite(v.role, color, size, -size / 2, -size / 2, v.face); ctx.restore();
            return;
        }
        const fade = v.fled && v.deadAt ? Math.max(0, Math.min(1, (v.deadAt - now) / 250)) : 1;
        ctx.globalAlpha = fade * (v.stealthed ? .5 : 1);
        if (v.lunge) {
            const q = (now - v.lunge.t) / 200;
            if (q > 0 && q < 1) { const push = Math.sin(q * Math.PI) * T * .28; x += (v.lunge.dx || (v.lunge.dy ? 0 : v.face)) * push; y += v.lunge.dy * push; } else if (q >= 1) v.lunge = null;
        }
        const hit = v.hitAt && now >= v.hitAt && now < v.hitAt + 170;
        if (hit) x += Math.sin(now / 9) * T * .05;
        if (v.fly) lift = T * (.34 + .07 * Math.sin(sec * 3.2 + v.phase));
        else if (v.naval || v.embarked) lift = T * .035 * Math.sin(sec * 2 + v.phase);
        else if (v.moving) lift = Math.abs(Math.sin(v.step * Math.PI * 2)) * T * .1;
        const ring = this._ring(v), ry = y - T * .17;
        ctx.drawImage(ring, Math.round(x - ring.width / 2), Math.round(ry - ring.height / 2));
        if (v.fly) this._shadow(ctx, x / T + .1, ry / T + .02, .3, .11, .45);
        if (v.lastStand) { ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = T * .07; const q = (sec * 1.2 + v.phase) % 1, al = ctx.globalAlpha; ctx.globalAlpha = al * (1 - q); ctx.beginPath(); ctx.ellipse(x, ry, T * (.45 + .35 * q), T * (.2 + .16 * q), 0, 0, 7); ctx.stroke(); ctx.globalAlpha = al; }
        if (v.embarked) { const R = Math.round(T * 1.3); this._sprite('raft', color, R, x - R / 2, y - R - lift, v.face); lift += T * .3; }
        const left = x - size / 2, top = y - size - lift;
        this._sprite(v.role, color, size, left, top, v.face);
        if (hit) { ctx.globalCompositeOperation = 'lighter'; this._sprite(v.role, color, size, left, top, v.face); ctx.globalCompositeOperation = 'source-over'; }
        if (v.fortified && !v.naval) { const B = Math.round(T * .95); this._sprite('sandbags', '', B, x - B / 2, y - B * .93); }
        if (v.retreating) { const B = Math.round(T * .62); this._sprite('whiteflag', '', B, x - v.face * T * .42 - B / 2, top - T * .02); }
        if (v.badge) { const B = this._badge(v.badge); ctx.drawImage(B, Math.round(x - v.face * T * .5 - B.width / 2), Math.round(y - T * .78 - lift)); }
        // HP falls while the blows land.
        const hp = v.hp0 + (v.hp - v.hp0) * Math.max(0, Math.min(1, (k - .45) / .45)), part = Math.max(0, Math.min(1, hp / v.maxHp));
        let tagY = top - T * .04;
        if (part < .999) {
            const bw = T * .8, bh = Math.max(3, T * .13), bx = x - bw / 2;
            tagY -= bh * .4;
            ctx.fillStyle = '#1b1726'; ctx.fillRect(bx - 1, tagY - 1, bw + 2, bh + 2);
            ctx.fillStyle = part > .55 ? '#5fd35a' : part > .28 ? '#ffc933' : '#f0483e'; ctx.fillRect(bx, tagY, bw * part, bh);
            ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(bx, tagY, bw * part, bh * .35);
        }
        if (v.stars) { const B = Math.round(T * .32); for (let i = 0; i < v.stars; i++) this._sprite('star', '', B, x + (i - v.stars / 2) * B * .86, tagY - B * .95); }
        ctx.globalAlpha = 1;
    }
    _drawDecal(ctx, d) {
        const T = this.T, a = Math.max(0, 1 - (this.turn - d.turn) / 26), x = (d.x + .5) * T, y = (d.y + .7) * T;
        ctx.save(); ctx.translate(x, y);
        if (d.kind === 'corpse') {
            const S = Math.round(T * 1.05);
            ctx.globalAlpha = .42 * a; ctx.rotate(-Math.PI / 2 * d.v.face);
            this._sprite(d.v.role, '#6d6875', S, -S / 2, -S / 2, d.v.face);
        } else { ctx.globalAlpha = (d.kind === 'wreck' ? .85 : .7) * a; this._sprite(d.kind, '', T, -T / 2, -T / 2); }
        ctx.restore();
    }

    // ===== EFFECTS (q runs 0..1) =====
    _drawFx(ctx, f, q) {
        const T = this.T, x = (f.x + .5) * T, y = (f.y + .5) * T, out = 1 - q;
        const disc = (X, Y, R, col, a = 1) => { ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X, Y, Math.max(0, R), 0, 7); ctx.fill(); };
        ctx.save(); ctx.lineCap = 'round';
        if (f.type === 'shot') {
            const dist = Math.hypot(f.tx - f.x, f.ty - f.y), arc = { arrow: .16, cannonball: .28, magic: .05, fire: .1, bullet: 0 }[f.kind] ?? .1;
            const at = s => [(f.x + .5 + (f.tx - f.x) * s) * T, (f.y + .4 + (f.ty - f.y) * s - Math.sin(s * Math.PI) * dist * arc) * T];
            const [X, Y] = at(q), [X0, Y0] = at(Math.max(0, q - .06)), ang = Math.atan2(Y - Y0, X - X0);
            if (f.kind === 'cannonball') {
                for (let i = 1; i < 5; i++) { const [a, b] = at(Math.max(0, q - i * .05)); disc(a, b, T * .1, '#d8d4dc', .5 - i * .1); }
                this._shadow(ctx, f.x + .5 + (f.tx - f.x) * q, f.y + .8 + (f.ty - f.y) * q, .13, .06); ctx.globalAlpha = 1;
                disc(X, Y, T * .17, '#1b1726'); disc(X - T * .05, Y - T * .05, T * .055, '#b8c0cc');
            } else if (f.kind === 'magic' || f.kind === 'fire') {
                const [c1, c2] = f.kind === 'fire' ? ['#ff7a1f', '#ffe27a'] : ['#a45cff', '#e9f6ff'];
                for (let i = 4; i > 0; i--) { const [a, b] = at(Math.max(0, q - i * .05)); disc(a, b, T * (.2 - i * .03), c1, .6 - i * .1); }
                disc(X, Y, T * .3, c1, .35); disc(X, Y, T * .17, c1); disc(X, Y, T * .09, c2);
            } else {
                const L = T * (f.kind === 'bullet' ? .3 : .5), dx = Math.cos(ang) * L, dy = Math.sin(ang) * L;
                const line = (col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(X - dx, Y - dy); ctx.lineTo(X, Y); ctx.stroke(); };
                line('#1b1726', T * .13); line(f.kind === 'bullet' ? '#ffe27a' : '#f3dfb6', T * .06);
                if (f.kind !== 'bullet') disc(X, Y, T * .08, '#dfe7f0');
            }
        } else if (f.type === 'smoke') {
            if (q < .25) disc(x + Math.cos(f.dir) * T * .5, y + Math.sin(f.dir) * T * .5, T * .19 * f.big, '#ffd95a', 1);
            for (let i = 0; i < 4; i++) disc(x + Math.cos(f.dir + (i - 1.5) * .5) * T * (.4 + q * .4), y + Math.sin(f.dir + (i - 1.5) * .5) * T * (.4 + q * .4) - q * T * .2, T * (.1 + .14 * q) * f.big, i % 2 ? '#efecf2' : '#c9c4d1', .8 * out);
        } else if (f.type === 'boom') {
            if (f.crater) { f.crater = false; if (this._at(f.x, f.y) !== 'b' && !'wlv'.includes(this._at(f.x, f.y))) this.decals.push({ kind: 'crater', x: f.x, y: f.y - .05, turn: this.turn }); }
            for (let i = 0; i < 7; i++) { const a = i * .9 + f.x, r = T * (.15 + .5 * q); disc(x + Math.cos(a) * r, y + Math.sin(a) * r - q * T * .15, T * .2 * (1 - q * .5), i % 2 ? '#6b6270' : '#8f8795', .8 * out); }
            if (q < .6) { disc(x, y, T * (.25 + .5 * q), '#ff7a1f', 1 - q * 1.5); disc(x, y, T * (.16 + .3 * q), '#ffe27a', 1 - q * 1.6); }
        } else if (f.type === 'splash') {
            ctx.globalAlpha = out; ctx.strokeStyle = '#f2fcff'; ctx.lineWidth = T * .07; ctx.beginPath(); ctx.ellipse(x, y + T * .2, T * (.2 + .45 * q), T * (.08 + .18 * q), 0, 0, 7); ctx.stroke();
            for (let i = 0; i < 7; i++) { const s = (i - 3) / 3; disc(x + s * T * .5 * q, y + T * .2 - Math.sin(Math.min(1, q * 1.15) * Math.PI) * T * (1 - Math.abs(s) * .5), T * .09, i % 2 ? '#bfe9fb' : '#ffffff', out + .2); }
        } else if (f.type === 'burst') {
            ctx.globalAlpha = out; ctx.strokeStyle = f.gold ? '#ffe27a' : '#c795ff'; ctx.lineWidth = T * .1 * out + 1; ctx.beginPath(); ctx.arc(x, y, T * (.2 + .6 * q), 0, 7); ctx.stroke();
            for (let i = 0; i < 6; i++) disc(x + Math.cos(i * 1.05) * T * .7 * q, y + Math.sin(i * 1.05) * T * .7 * q, T * .07, '#fff', out);
        } else if (f.type === 'hit') {
            ctx.globalAlpha = out; ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = T * .08; ctx.beginPath();
            for (let i = 0; i < 6; i++) { const a = i * 1.047 + .3; ctx.moveTo(x + Math.cos(a) * T * .16, y + Math.sin(a) * T * .16); ctx.lineTo(x + Math.cos(a) * T * (.25 + .25 * q), y + Math.sin(a) * T * (.25 + .25 * q)); }
            ctx.stroke();
        } else if (f.type === 'heal') {
            ctx.fillStyle = '#6df08a';
            for (let i = 0; i < 4; i++) { const X = x + (i - 1.5) * T * .22, Y = y + T * (.3 - q * .8 - (i % 2) * .15), s = T * .07; ctx.globalAlpha = out; ctx.fillRect(X - s * 1.5, Y - s / 2, s * 3, s); ctx.fillRect(X - s / 2, Y - s * 1.5, s, s * 3); }
        } else if (f.type === 'text') {
            const px = Math.round(T * (f.crit ? .62 : .46)), text = (f.heal ? '+' : '') + Math.round(f.amount) + (f.crit ? '!' : '');
            ctx.globalAlpha = Math.min(1, out * 2.2); ctx.font = `900 ${px}px system-ui,"Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
            const X = x + f.off * T, Y = Math.max(px - this.top, y - T * (.45 + .6 * q));
            ctx.strokeStyle = '#1b1726'; ctx.lineWidth = Math.max(2, T * .11); ctx.strokeText(text, X, Y);
            ctx.fillStyle = f.heal ? '#7df598' : f.crit ? '#ffd23f' : '#fff'; ctx.fillText(text, X, Y);
        }
        ctx.restore();
    }

    // ===== WEATHER =====
    _drawWeather(ctx, W, H, sec) {
        const T = this.T, kind = this.weather, r = (i, k) => this._hash(i, k, 40);
        if (this.calm) sec = 0;
        ctx.save();
        if (kind === 'rain' || kind === 'storm') {
            const storm = kind === 'storm', n = Math.round(this.w * this.h * (storm ? .3 : .18)), lean = storm ? .35 : .15, len = T * (storm ? .6 : .45);
            ctx.fillStyle = storm ? 'rgba(18,20,58,.24)' : 'rgba(40,60,100,.1)'; ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = storm ? 'rgba(214,232,255,.45)' : 'rgba(220,238,255,.5)'; ctx.lineWidth = Math.max(1, T * .035); ctx.beginPath();
            for (let i = 0; i < n; i++) { const y = (r(i, 1) + sec * (1.1 + r(i, 2) * .5) * 20 / this.h) % 1 * (H + len) - len, x = ((r(i, 3) * W - y * lean) % W + W) % W; ctx.moveTo(x, y); ctx.lineTo(x - len * lean, y + len); }
            ctx.stroke();
            const f = sec % 7;                                                 // one soft flash every 7 s, never a strobe
            if (storm && !this.calm && f < .5) { ctx.fillStyle = `rgba(235,240,255,${.2 * (1 - f / .5)})`; ctx.fillRect(0, 0, W, H); }
        } else if (kind === 'fog') {
            if (!this.fogBlob) {
                const c = this.fogBlob = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128;
                const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(236,241,247,.36)'); g.addColorStop(1, 'rgba(236,241,247,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
            }
            ctx.fillStyle = 'rgba(222,230,240,.16)'; ctx.fillRect(0, 0, W, H);
            for (let i = 0; i < 7; i++) { const bw = W * (.45 + r(i, 1) * .3), bh = bw * .45, x = (r(i, 2) + sec * .012 * (1 + r(i, 3))) % 1 * (W + bw) - bw; ctx.drawImage(this.fogBlob, x, r(i, 4) * H - bh / 2, bw, bh); }
        } else if (kind === 'wind') {
            ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = Math.max(1, T * .05); ctx.lineCap = 'round'; ctx.beginPath();
            for (let i = 0; i < 12; i++) { const L = T * (1.5 + r(i, 1) * 2), x = (r(i, 2) + sec * (.14 + r(i, 3) * .1)) % 1 * (W + L) - L, y = r(i, 4) * H; ctx.moveTo(x, y); ctx.bezierCurveTo(x + L * .4, y - T * .25, x + L * .7, y + T * .25, x + L, y - T * .05); }
            ctx.stroke(); ctx.fillStyle = '#b7d86a';
            for (let i = 0; i < 14; i++) { const x = (r(i, 6) + sec * (.1 + r(i, 7) * .1)) % 1 * W, y = r(i, 8) * H + Math.sin(sec * 3 + i) * T * .4; ctx.beginPath(); ctx.ellipse(x, y, T * .1, T * .045, sec * 2 + i, 0, 7); ctx.fill(); }
        }
        ctx.restore();
    }
}
BattleRenderer.SHIPS = new Set(['warship', 'transport', 'submarine', 'carrier', 'destroyer']);
if (typeof window !== 'undefined') window.BattleRenderer = BattleRenderer;
