// ===== BATTLE ENGINE =====
// Rules only: no drawing, no page access. The page reads battleUnits, camps,
// tents, bridges, control, weather and turnEvents after every processTurn().
//
// gameState.setup (all optional):
//   { sides: ['A', 'B', ...], zones: { A: {x1,x2,y1,y2}, ... },
//     relations: { 'A|B': 'rival'|'neutral'|'friendly' },   // rival unless stated
//     attacker: 'auto'|'both'|side, stance: { A: 'auto'|'attack'|'defend', ... },
//     turnLimit, seed, A: { supply, morale }, B: { supply, morale }, ... }

const NAVAL_ROLES = ['warship', 'transport', 'submarine', 'carrier', 'destroyer'];
const LAND_MOVEMENT = ['foot', 'mounted', 'heavy', 'mechanical'];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// With three or more sides, how strongly armies prefer the most powerful rival over
// one that is already beaten down (in target-score points; one tile of distance is 6). Scales with each side
// beyond two, and counts for less against rivals within reach.
const BALANCE = 450;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

class BattleEngine {
    constructor(gameState) {
        this.state = gameState;
        const setup = gameState.setup || {};

        // One seeded generator for everything: same seed + same armies = same battle.
        this.seed = (setup.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
        this.rngState = this.seed;

        this.logs = [];
        this.turnEvents = [];
        this.camps = [];
        this.bridges = [];
        this.tents = [];
        this.occupied = new Map();
        this.turnLimit = setup.turnLimit || 120;
        this.quietTurns = 0;
        this.sides = setup.sides || ['A', 'B'];
        const layout = setup.zones ? [] : layoutZones(this.map, this.sides.length) || [];
        this.zones = setup.zones || this.bySide((_, i) => layout[i] || this.map.sideAZone);
        this.relations = { ...setup.relations };
        this.fleetOnlyTurns = this.bySide(() => 0);
        this.fallen = {};          // side -> how it was knocked out
        // Sides that never had a rival are bystanders, not winners.
        this.involved = new Set(this.sides.filter(a => this.sides.some(b => this.hostile(a, b))));
        this.siegeState = { phase: 'initial' };

        this.weather = this.randomWeather();
        this.weatherDuration = this.randInt(10, 24);

        const army = side => ({
            supply: clamp(setup[side]?.supply ?? 100, 0, 100),
            morale: clamp(setup[side]?.morale ?? 100, 1, 100),
            phase: 'attack', resources: 50,
            isRouting: false, isLastStand: false, routTurns: 0, hasRallied: false
        });
        this.armyStats = this.bySide(army);

        this.state.battleUnits.forEach(unit => this.initUnit(unit));
        this.startCount = this.bySide(side => this.state.battleUnits.filter(u => u.side === side).length);

        this.determineRoles(setup.attacker || 'auto', setup.stance || {});
        this.initControl();
        this.sides.forEach(side => this.placeStartingCamp(side));
    }

    // ===== RELATIONSHIPS =====
    bySide(make) { return Object.fromEntries(this.sides.map((side, i) => [side, make(side, i)])); }
    relation(a, b) { return a === b ? 'friendly' : this.relations[pairKey(a, b)] || 'rival'; }
    hostile(a, b) { return this.relation(a, b) === 'rival'; }
    allied(a, b) { return this.relation(a, b) === 'friendly'; }

    measurePower() {
        if (this.sides.length < 3) return;
        this.power = this.bySide(side => this.getActiveUnits(side).reduce((t, u) => t + u.hp, 0));
    }
    topRival(side) { return Math.max(1, ...this.sides.filter(s => this.hostile(s, side)).map(s => this.power[s])); }

    // Stray fire turns a neutral side into a rival.
    provoke(attacker, victim) {
        if (this.relation(attacker, victim) !== 'neutral') return;
        this.relations[pairKey(attacker, victim)] = 'rival';
        this.involved.add(attacker).add(victim);
        this.addLog(`💢 Side ${attacker}'s fire hit Side ${victim}: they are now RIVALS!`, 'death');
    }

    initUnit(unit) {
        Object.assign(unit, {
            maxMovement: this.getMaxMovement(unit), isRetreating: false, isFortified: false,
            blockedTurns: 0, isBlocked: false, downed: false, downedTurns: 0, reviveProgress: 0,
            draggedBy: null, carryingId: null, lastDamageTurn: -99, lastAttackTurn: -99,
            turnPath: [{ x: unit.x, y: unit.y }], fled: false
        });
        unit.movementRemaining = unit.maxMovement;
        unit.veteranLevel ||= 0;
        unit.kills ||= 0;
        unit.turnsAlive ||= 0;
        unit.experience ||= 0;
        unit.buffs ||= [];
        unit.debuffs ||= [];
        unit.abilities ||= [];
        unit.positionHistory = [{ x: unit.x, y: unit.y, turn: this.state.turn || 0 }];
        if (unit.role === 'submarine') unit.stealthed = true;
        this.setOccupied(unit);
        unit.embarked = this.isAtSea(unit);
    }

    // ===== RANDOM =====
    rand() {
        this.rngState = (this.rngState + 0x6D2B79F5) | 0;
        let t = Math.imul(this.rngState ^ (this.rngState >>> 15), 1 | this.rngState);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    randInt(lo, hi) { return lo + Math.floor(this.rand() * (hi - lo + 1)); }

    // ===== WEATHER =====
    randomWeather() {
        const roll = this.rand() * 100;
        return roll < 40 ? 'clear' : roll < 60 ? 'rain' : roll < 75 ? 'fog' : roll < 90 ? 'wind' : 'storm';
    }

    getWeatherEffects() {
        switch (this.weather) {
            case 'rain': return { rangedPenalty: 0.7, speedPenalty: 0.9, description: '🌧️ Rain: Ranged -30%, Speed -10%' };
            case 'fog': return { rangedPenalty: 0.8, sightReduction: 2, description: '🌫️ Fog: Ranged -20%, Sight -2' };
            case 'wind': return { rangedPenalty: 0.85, flyingBonus: 1.2, description: '💨 Wind: Ranged -15%, Flying +20% speed' };
            case 'storm': return { rangedPenalty: 0.5, speedPenalty: 0.8, lightningChance: 0.01, description: '⛈️ Storm: Ranged -50%, Speed -20%, Lightning!' };
            default: return { description: '☀️ Clear: No effects' };
        }
    }

    updateWeather() {
        if (--this.weatherDuration > 0) return;
        const old = this.weather;
        this.weather = this.randomWeather();
        this.weatherDuration = this.randInt(10, 24);
        if (old !== this.weather) this.addLog(`🌤️ Weather changed: ${this.getWeatherEffects().description}`, 'info');
    }

    // ===== GRID =====
    get map() { return this.state.selectedMap; }
    key(x, y) { return y * this.map.width + x; }
    setOccupied(unit) { this.occupied.set(this.key(unit.x, unit.y), unit); }
    clearOccupied(unit) {
        const k = this.key(unit.x, unit.y);
        if (this.occupied.get(k) === unit) this.occupied.delete(k);
    }
    getOccupant(x, y) { return this.occupied.get(this.key(x, y)); }
    isValidPosition(x, y) { return x >= 0 && x < this.map.width && y >= 0 && y < this.map.height; }
    getDistance(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
    terrainCode(x, y) { return this.map.terrain[y]?.[x] || 'g'; }
    getTerrainAt(x, y) { return TERRAIN_TYPES[this.terrainCode(x, y)] || TERRAIN_TYPES.g; }
    hasBridgeAt(x, y) { return this.bridges.some(b => b.x === x && b.y === y); }
    isWater(x, y) { return this.terrainCode(x, y) === 'w' && !this.hasBridgeAt(x, y); }
    isNaval(unit) { return unit.movement === 'naval'; }
    isAtSea(unit) { return LAND_MOVEMENT.includes(unit.movement) && this.isWater(unit.x, unit.y); }

    getMaxMovement(unit) {
        const bonus = { flying: 1, mounted: 1, ethereal: 1, naval: 1, heavy: -1, swimming: 1, amphibious: 0 };
        return Math.max(1, Math.floor((unit.speed || 5) / 2) + (bonus[unit.movement] || 0));
    }

    hasTransport(side) {
        return this.state.battleUnits.some(u => this.allied(u.side, side) && u.role === 'transport' && u.alive && !u.downed);
    }

    // Cost of entering a tile; Infinity = impossible. `crossing` lets land units
    // use boats over water (quick with a Transport afloat) and wade through swamp.
    getMovementCost(unit, x, y, crossing = false) {
        const code = this.terrainCode(x, y);
        if (code === 'w' && this.hasBridgeAt(x, y)) return 1;
        const table = MOVEMENT_TYPES[unit.movement] || MOVEMENT_TYPES.foot;
        const cost = table[this.getTerrainAt(x, y).name.toLowerCase()] || 1;
        if (cost < 100) return cost;
        if (crossing && LAND_MOVEMENT.includes(unit.movement)) {
            if (code === 'w') return this.hasTransport(unit.side) ? 1 : 2.5;
            if (code === 'p') return 4;
        }
        return Infinity;
    }

    // Dijkstra from the unit over the whole map. Allies can be walked past but
    // not stopped on; enemies block.
    buildPathMap(unit, crossing = false) {
        const { width, height } = this.map, size = width * height;
        const cost = new Float64Array(size).fill(Infinity), prev = new Int32Array(size).fill(-1);
        const heap = [];
        const push = (c, k) => {
            let i = heap.push([c, k]) - 1;
            while (i > 0) {
                const p = (i - 1) >> 1;
                if (heap[p][0] <= heap[i][0]) break;
                [heap[p], heap[i]] = [heap[i], heap[p]]; i = p;
            }
        };
        const pop = () => {
            const top = heap[0], last = heap.pop();
            if (heap.length) {
                heap[0] = last;
                for (let i = 0; ;) {
                    let s = i; const l = 2 * i + 1, r = l + 1;
                    if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
                    if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
                    if (s === i) break;
                    [heap[s], heap[i]] = [heap[i], heap[s]]; i = s;
                }
            }
            return top;
        };
        const start = this.key(unit.x, unit.y);
        cost[start] = 0;
        push(0, start);
        while (heap.length) {
            const [c, k] = pop();
            if (c > cost[k]) continue;
            const x = k % width, y = (k - x) / width;
            for (const [dx, dy] of DIRS) {
                const nx = x + dx, ny = y + dy;
                if (!this.isValidPosition(nx, ny)) continue;
                const occupant = this.getOccupant(nx, ny);
                if (occupant && !this.allied(occupant.side, unit.side)) continue;
                const nc = c + this.getMovementCost(unit, nx, ny, crossing) + (occupant ? 0.5 : 0);
                const nk = this.key(nx, ny);
                if (nc < cost[nk]) { cost[nk] = nc; prev[nk] = k; push(nc, nk); }
            }
        }
        return { cost, prev, start, crossing };
    }

    isFree(unit, x, y) {
        const occupant = this.getOccupant(x, y);
        return !occupant || occupant === unit;
    }

    // Walk toward tile k as far as this turn allows, ending on an empty tile.
    walkTo(unit, paths, k, limit = Infinity) {
        if (k === paths.start || paths.cost[k] === Infinity) return false;
        const width = this.map.width, route = [];
        for (let n = k; n !== paths.start && n !== -1; n = paths.prev[n]) route.unshift(n);

        const budget = Math.min(unit.movementRemaining, limit) - (unit.carryingId ? 1 : 0);
        let stop = -1, spent = 0;
        for (let i = 0; i < route.length; i++) {
            const x = route[i] % width, y = (route[i] - x) / width;
            spent += this.getMovementCost(unit, x, y, paths.crossing);
            if (spent > budget && i > 0) break; // one step is always allowed
            if (this.isFree(unit, x, y)) stop = i;
            if (spent > budget) break;
        }
        if (stop < 0) return false;

        const from = { x: unit.x, y: unit.y };
        this.clearOccupied(unit);
        for (let i = 0; i <= stop; i++) {
            unit.x = route[i] % width;
            unit.y = (route[i] - unit.x) / width;
            unit.turnPath.push({ x: unit.x, y: unit.y });
            this.raidStructures(unit);
        }
        this.setOccupied(unit);
        unit.movementRemaining = 0;
        unit.isFortified = false;
        unit.blockedTurns = 0;
        unit.isBlocked = false;
        unit.positionHistory.push({ x: unit.x, y: unit.y, turn: this.state.turn });
        if (unit.positionHistory.length > 20) unit.positionHistory.shift();

        const wasAtSea = unit.embarked;
        unit.embarked = this.isAtSea(unit);
        if (!wasAtSea && unit.embarked) this.addLog(`🚣 ${unit.name} takes to the boats!`, 'info');
        if (wasAtSea && !unit.embarked) this.addLog(`🏖️ ${unit.name} storms ashore!`, 'info');

        const carried = unit.carryingId && this.findUnit(unit.carryingId);
        if (carried) {
            carried.x = from.x; carried.y = from.y;
            carried.turnPath.push({ x: carried.x, y: carried.y });
        }
        return true;
    }

    // Reachable empty tile with the lowest score(x, y, cost).
    bestTile(unit, paths, score) {
        const width = this.map.width;
        let best = -1, bestScore = Infinity;
        for (let k = 0; k < paths.cost.length; k++) {
            if (paths.cost[k] === Infinity) continue;
            const x = k % width, y = (k - x) / width;
            if (!this.isFree(unit, x, y)) continue;
            const s = score(x, y, paths.cost[k]);
            if (s < bestScore) { bestScore = s; best = k; }
        }
        return best;
    }

    moveToward(unit, x, y) {
        const paths = this.buildPathMap(unit, unit.embarked);
        const k = this.bestTile(unit, paths, (tx, ty, c) => (Math.abs(tx - x) + Math.abs(ty - y)) * 10 + c * 0.1);
        return k >= 0 && this.walkTo(unit, paths, k);
    }

    // ===== SIDES, CAMPS, GROUND HELD =====
    zone(side) { return this.zones[side]; }
    zoneCenter(side) {
        const z = this.zone(side);
        return { x: Math.round((z.x1 + z.x2) / 2), y: Math.round((z.y1 + z.y2) / 2) };
    }

    // Where the nearest rival started (the middle of the map if there is none).
    rivalCenter(side) {
        const here = this.zoneCenter(side);
        const rivals = this.sides.filter(s => this.hostile(side, s) && !this.fallen[s]).map(s => this.zoneCenter(s));
        return rivals.sort((a, b) => this.getDistance(here, a) - this.getDistance(here, b))[0]
            || { x: Math.floor(this.map.width / 2), y: Math.floor(this.map.height / 2) };
    }

    determineRoles(attacker, stance) {
        if (attacker === 'auto' && this.sides.length === 2) {
            const mid = { x: this.map.width / 2, y: this.map.height / 2 };
            const [a, b] = this.sides, far = side => this.getDistance(this.zoneCenter(side), mid);
            attacker = far(b) > far(a) ? b : a;
        }
        for (const side of this.sides) {
            const usual = ['auto', 'both', side].includes(attacker) ? 'attack' : 'defend';
            this.armyStats[side].phase = ['attack', 'defend'].includes(stance[side]) ? stance[side] : usual;
        }
        this.defenders = this.sides.filter(side => this.armyStats[side].phase === 'defend');
        if (this.defenders.length === this.sides.length) this.defenders = [];
        this.attacker = this.sides.length === 2 && this.defenders.length ? this.sides.find(s => !this.defenders.includes(s)) : 'both';
    }

    canBuildAt(x, y) { return !['w', 'l', 'v'].includes(this.terrainCode(x, y)); }

    placeStartingCamp(side) {
        const z = this.zone(side), c = this.zoneCenter(side), enemy = this.rivalCenter(side);
        let best = null, bestScore = Infinity;
        for (let y = z.y1; y <= z.y2; y++) for (let x = z.x1; x <= z.x2; x++) {
            if (!this.isValidPosition(x, y) || !this.canBuildAt(x, y)) continue;
            // behind the middle of the zone, away from the enemy
            const s = this.getDistance({ x, y }, c) - this.getDistance({ x, y }, enemy) * 0.6;
            if (s < bestScore) { bestScore = s; best = { x, y }; }
        }
        if (best) this.camps.push({ ...best, side, builtBy: null, turn: 0 });
    }

    buildCamp(unit) {
        const stats = this.armyStats[unit.side];
        const mine = this.camps.filter(c => c.side === unit.side);
        if (stats.resources < 20 || mine.length >= 3 || !this.canBuildAt(unit.x, unit.y)) return false;
        if (mine.some(c => this.getDistance(c, unit) < 7)) return false;
        if (this.getEnemies(unit).some(e => this.getDistance(e, unit) <= 4)) return false;
        stats.resources -= 20;
        this.camps.push({ x: unit.x, y: unit.y, side: unit.side, builtBy: unit.id, turn: this.state.turn });
        this.addLog(`🏕️ ${unit.name} set up a supply camp!`, 'info');
        return true;
    }

    buildTent(unit) {
        const mine = this.tents.filter(t => t.side === unit.side);
        if (mine.length >= 4 || !this.canBuildAt(unit.x, unit.y)) return false;
        if (mine.some(t => this.getDistance(t, unit) < 3)) return false;
        this.tents.push({ x: unit.x, y: unit.y, side: unit.side, builtBy: unit.id, turn: this.state.turn });
        this.addLog(`⛺ ${unit.name} set up a field tent`, 'info');
        return true;
    }

    // Walking over an enemy camp destroys it and cuts that army's supply.
    raidStructures(unit) {
        const hit = s => s.x === unit.x && s.y === unit.y && this.hostile(s.side, unit.side);
        for (const camp of this.camps.filter(hit)) {
            const stats = this.armyStats[camp.side];
            this.camps = this.camps.filter(c => c !== camp);
            stats.supply = Math.max(0, stats.supply - 25);
            stats.morale = Math.max(0, stats.morale - 6);
            this.addLog(`🔥 ${unit.name} burned an enemy supply camp! (-25 supply)`, 'death');
        }
        this.tents = this.tents.filter(t => !hit(t));
    }

    fortify(unit) {
        if (unit.isFortified || this.isNaval(unit) || unit.embarked) return;
        unit.isFortified = true;
    }

    // control[side][y][x]: that side's grip on the tile, 0 to 1; null = open water.
    // Whoever has the strongest grip holds it.
    initControl() {
        const rows = make => Array.from({ length: this.map.height }, (_, y) => Array.from({ length: this.map.width }, (_, x) => make(x, y)));
        this.control = this.bySide(side => rows((x, y) => {
            if (this.terrainCode(x, y) === 'w') return null;
            const gaps = this.sides.map(s => zoneGap(this.zones[s], x, y)), mine = zoneGap(this.zones[side], x, y);
            const inside = gaps.filter(g => g === 0).length;
            if (inside) return mine === 0 ? 1 / inside : 0;
            return (1 / mine) / gaps.reduce((sum, g) => sum + 1 / g, 0);
        }));
    }

    updateControl() {
        const { width, height } = this.map, pull = this.bySide(() => new Float64Array(width * height));
        for (const u of this.state.battleUnits) {
            if (!u.alive || u.downed || u.embarked || this.isNaval(u)) continue;
            const weight = u.isHero ? 1.4 : 1;
            for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
                const d = Math.abs(dx) + Math.abs(dy);
                if (d <= 4 && this.isValidPosition(u.x + dx, u.y + dy)) pull[u.side][this.key(u.x + dx, u.y + dy)] += weight * (1 - d / 5);
            }
        }
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            if (this.terrainCode(x, y) === 'w') continue;
            const k = this.key(x, y);
            for (const side of this.sides) {
                const net = pull[side][k] - Math.max(...this.sides.filter(s => s !== side).map(s => pull[s][k]));
                if (Math.abs(net) > 0.05) this.control[side][y][x] = clamp(this.control[side][y][x] + clamp(net, -1, 1) * 0.175, 0, 1);
            }
        }
    }

    holderOf(x, y, sides = this.sides) {
        let best = null, grip = 0;
        for (const side of sides) if (this.control[side][y][x] !== null && this.control[side][y][x] >= grip) { grip = this.control[side][y][x]; best = side; }
        return best;
    }

    getGroundHeld() {
        const tiles = this.bySide(() => 0);
        let land = 0;
        for (let y = 0; y < this.map.height; y++) for (let x = 0; x < this.map.width; x++) {
            const holder = this.holderOf(x, y);
            if (holder) { tiles[holder]++; land++; }
        }
        let left = 100;
        return this.bySide((side, i) => {
            const share = i === this.sides.length - 1 ? left : Math.min(left, Math.round(tiles[side] / (land || 1) * 100));
            left -= share;
            return share;
        });
    }

    // ===== UNIT LOOKUPS =====
    findUnit(id) { return this.state.battleUnits.find(u => u.id === id); }
    isActive(u) { return u.alive && !u.downed; }
    getActiveUnits(side) { return this.state.battleUnits.filter(u => u.side === side && this.isActive(u)); }
    getEnemies(unit) { return this.state.battleUnits.filter(u => this.isActive(u) && this.hostile(u.side, unit.side)); }
    // Everyone a stray shell can hurt: rivals, and neutrals who get in the way.
    getInBlast(unit) { return this.state.battleUnits.filter(u => this.isActive(u) && !this.allied(u.side, unit.side)); }
    getAllies(unit) { return this.state.battleUnits.filter(u => u !== unit && this.isActive(u) && this.allied(u.side, unit.side)); }

    canTarget(unit, enemy) {
        const dist = this.getDistance(unit, enemy);
        if (enemy.stealthed && dist > 2) return false;
        // Torpedoes only hit things on the water.
        if (unit.role === 'submarine') return this.isNaval(enemy) || this.isWater(enemy.x, enemy.y);
        return true;
    }

    getRange(unit) {
        const sight = this.getWeatherEffects().sightReduction || 0;
        return Math.max(Math.min(unit.range || 1, 2), (unit.range || 1) - sight);
    }

    isFlankingTarget(attacker, defender) {
        // Flanked = another of the defender's enemies stands on the opposite side.
        const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
        const o = this.isValidPosition(defender.x + dx, defender.y + dy) && this.getOccupant(defender.x + dx, defender.y + dy);
        return !!o && o !== attacker && this.hostile(o.side, defender.side);
    }

    getShieldWallBonus(unit) {
        if (unit.role !== 'heavy' && unit.role !== 'infantry') return 0;
        let adjacent = 0;
        for (const [dx, dy] of DIRS) {
            const o = this.isValidPosition(unit.x + dx, unit.y + dy) && this.getOccupant(unit.x + dx, unit.y + dy);
            if (o && this.allied(o.side, unit.side) && (o.role === 'heavy' || o.role === 'infantry')) adjacent++;
        }
        return adjacent * 4;
    }

    getCommanderAura(unit) {
        const near = this.getAllies(unit).some(a => a.isHero && this.getDistance(unit, a) <= 3);
        return near ? { attack: 3, defense: 2, morale: 5 } : { attack: 0, defense: 0, morale: 0 };
    }

    sum(list, field) { return (list || []).reduce((s, b) => s + (b[field] || 0), 0); }

    // ===== TARGETING =====
    // Best { enemy, tile, cost } for this unit, or null if nobody can be reached.
    chooseTarget(unit, paths) {
        const range = this.getRange(unit), width = this.map.width;
        let best = null;
        for (const enemy of this.getEnemies(unit)) {
            if (!this.canTarget(unit, enemy)) continue;
            let tile = -1, tileScore = Infinity;
            for (let dy = -range; dy <= range; dy++) {
                const span = range - Math.abs(dy);
                for (let dx = -span; dx <= span; dx++) {
                    const x = enemy.x + dx, y = enemy.y + dy;
                    if (!this.isValidPosition(x, y) || !this.isFree(unit, x, y)) continue;
                    const k = this.key(x, y), c = paths.cost[k];
                    if (c === Infinity) continue;
                    // shooters keep their distance, everyone likes cover
                    const s = c - (Math.abs(dx) + Math.abs(dy)) * 0.4 - (this.getTerrainAt(x, y).defenseBonus || 0) * 0.04;
                    if (s < tileScore) { tileScore = s; tile = k; }
                }
            }
            if (tile < 0) continue;
            const cost = paths.cost[tile];
            let score = -cost * 6 + (1 - enemy.hp / enemy.maxHp) * 30 + Math.max(0, 25 - enemy.defense) * 0.5 + this.rand() * 8;
            if (cost <= unit.maxMovement) score += 25;
            if (enemy.isHero) score += 10;
            if (enemy.role === 'healer' || enemy.role === 'mage' || enemy.role === 'siege') score += 12;
            if (enemy.embarked) score += 20;
            if (this.isNaval(unit) && this.isNaval(enemy)) score += 25;
            if (!this.isNaval(unit) && this.isNaval(enemy)) score -= 20;
            if (this.power) score -= BALANCE * (this.sides.length - 2) * (cost <= unit.maxMovement ? 0.3 : 1) * (1 - this.power[enemy.side] / this.topRival(unit.side));
            if (!best || score > best.score) best = { enemy, tile, cost, score };
        }
        return best;
    }

    // Nothing reachable: short river -> bridge, otherwise boats.
    crossWater(unit) {
        const paths = this.buildPathMap(unit, true), width = this.map.width;
        const pick = this.chooseTarget(unit, paths);
        if (!pick) return null;
        const route = [];
        for (let n = pick.tile; n !== paths.start && n !== -1; n = paths.prev[n]) route.unshift(n);
        const at = k => [k % width, Math.floor(k / width)];
        const first = route.findIndex(k => this.isWater(...at(k)));
        const stats = this.armyStats[unit.side];
        if (first === 0 && !unit.embarked && stats.resources >= 15 && ['infantry', 'heavy', 'hero', 'siege'].includes(unit.role)) {
            let run = 0;
            while (run < route.length && this.isWater(...at(route[run]))) run++;
            if (run <= 3) {
                const [x, y] = at(route[0]);
                stats.resources -= 15;
                this.bridges.push({ x, y, side: unit.side, builtBy: unit.id, turn: this.state.turn });
                this.addLog(`🌉 ${unit.name} bridges the water at (${x},${y})!`, 'info');
                this.event('ability', unit);
                return { acted: true };
            }
        }
        return { paths, pick };
    }

    // ===== DAMAGE =====
    calculateDamage(attacker, defender, ability = null) {
        const army = this.armyStats[attacker.side];
        const dist = this.getDistance(attacker, defender);
        let damage = ability?.damage || attacker.attack;
        let defense = defender.defense;

        damage += this.sum(attacker.buffs, 'attackBonus') - this.sum(attacker.debuffs, 'attackDebuff');
        damage += this.getCommanderAura(attacker).attack + attacker.veteranLevel * 3;
        damage = Math.max(3, damage);
        damage *= (0.7 + army.morale / 100 * 0.4) * (0.6 + army.supply / 100 * 0.4);

        const weather = this.getWeatherEffects();
        if (dist > 1 && weather.rangedPenalty) damage *= weather.rangedPenalty;
        if (attacker.embarked) damage *= 0.5;

        const ship = this.isNaval(attacker), vsShip = this.isNaval(defender);
        if (ship && !vsShip && !defender.embarked) damage *= 0.6; // shore bombardment is inaccurate
        if (!ship && vsShip) damage *= ['siege', 'mage', 'hero', 'flying', 'swimming'].includes(attacker.role) ? 0.8 : 0.4;

        // Charge: melee troops that ran into contact hit harder.
        if (dist === 1 && attacker.turnPath.length > 2) damage *= 1.4;
        const flank = this.isFlankingTarget(attacker, defender);
        if (flank) damage *= 1.25;
        if (ability) {
            if (defender.weakness && ability.type === defender.weakness) damage *= 2;
            if (ability.execute && defender.hp < defender.maxHp * 0.3) damage *= 1.5;
            if ((ability.backstab || ability.stealthBonus) && (flank || attacker.stealthed)) damage *= 1.5;
        }

        if (!vsShip) defense += this.getTerrainAt(defender.x, defender.y).defenseBonus || 0;
        if (defender.isFortified) defense += 6;
        if (this.camps.some(c => this.allied(c.side, defender.side) && this.getDistance(defender, c) <= 3)) defense += 5;
        defense += this.getShieldWallBonus(defender) + this.getCommanderAura(defender).defense + defender.veteranLevel * 3;
        defense += this.sum(defender.buffs, 'defenseBonus') - this.sum(defender.debuffs, 'defenseDebuff');
        if (ability?.armorPierce) defense *= 0.5;
        if (defender.embarked) defense *= 0.5;
        defense = Math.max(0, defense);

        const isCrit = this.rand() < 0.1 + attacker.veteranLevel * 0.04;
        if (isCrit) damage *= 1.6;
        damage *= 0.72 * (60 / (defense + 60)) * (0.85 + this.rand() * 0.3);
        return { damage: Math.max(1, Math.floor(damage)), isCrit, isFlanking: flank };
    }

    hurt(target, damage, source, extra = {}) {
        if (source) this.provoke(source.side, target.side);
        target.hp -= damage;
        target.lastDamageTurn = this.state.turn;
        this.quietTurns = 0;
        this.event('damage', target, { amount: damage, ...extra });
        if (source) {
            source.experience += Math.floor(damage / 5);
            source.lastAttackTurn = this.state.turn;
        }
        if (target.hp <= 0 && this.isActive(target)) this.downUnit(target, source);
    }

    attack(attacker, defender) {
        const dist = this.getDistance(attacker, defender);
        const { damage, isCrit, isFlanking } = this.calculateDamage(attacker, defender);
        this.event('attack', attacker);
        if (dist > 1) this.projectile(attacker, defender);
        const notes = `${isCrit ? ' 💥CRIT!' : ''}${isFlanking ? ' 🗡️FLANK!' : ''}`;
        this.addLog(`${attacker.sprite} ${attacker.name} hits ${defender.sprite} ${defender.name} for ${damage}${notes}`, 'attack');
        attacker.stealthed = false;
        const spot = { x: defender.x, y: defender.y };
        this.hurt(defender, damage, attacker, { isCrit });

        // Shells burst: siege guns and big ships also hit whoever stands beside the target.
        if (['siege', 'warship', 'carrier'].includes(attacker.role) && dist > 1) {
            this.getInBlast(attacker).filter(e => e !== defender && this.getDistance(e, spot) === 1)
                .forEach(e => this.hurt(e, Math.max(1, Math.floor(damage * 0.35)), attacker));
        }
    }

    armyScale(side) { return clamp(20 / Math.max(1, this.startCount[side]), 0.3, 2.5); }

    changeMorale(side, amount) {
        const stats = this.armyStats[side];
        stats.morale = clamp(stats.morale + amount * (amount < 0 ? this.armyScale(side) : 1), 0, 100);
    }

    downUnit(unit, source) {
        unit.hp = 0;
        unit.isRetreating = unit.isFortified = false;
        this.dropCarried(unit);
        this.clearOccupied(unit);
        this.changeMorale(unit.side, unit.isHero ? -12 : -6.5);
        if (source) {
            source.kills++;
            source.experience += unit.isHero ? 50 : 20;
            this.changeMorale(source.side, unit.isHero ? 4 : 1);
            this.checkVeteranUpgrade(source);
        }
        // Ships sink, summons fade and boats go down with everyone aboard.
        if (this.isNaval(unit) || unit.isSummon || unit.embarked) {
            this.killUnit(unit, this.isNaval(unit) ? '🌊 sinks!' : unit.embarked ? 'is lost at sea!' : 'is destroyed!');
            return;
        }
        unit.downed = true;
        unit.downedTurns = unit.reviveProgress = 0;
        this.event('downed', unit);
        this.addLog(`💫 ${unit.sprite} ${unit.name} is DOWN! (can be rescued)`, 'info');
    }

    killUnit(unit, how = 'has been slain!') {
        unit.alive = false;
        unit.downed = false;
        unit.hp = 0;
        this.clearOccupied(unit);
        const rescuer = unit.draggedBy && this.findUnit(unit.draggedBy);
        if (rescuer) rescuer.carryingId = null;
        this.event('death', unit);
        this.addLog(`💀 ${unit.sprite} ${unit.name} ${how}`, 'death');
        this.changeMorale(unit.side, unit.isHero ? -8 : -2);
    }

    checkVeteranUpgrade(unit) {
        const level = unit.kills >= 8 ? 3 : unit.kills >= 4 ? 2 : unit.kills >= 2 ? 1 : 0;
        while (unit.veteranLevel < level) {
            unit.veteranLevel++;
            const gain = unit.veteranLevel * 5;
            unit.maxHp += gain;
            unit.hp += gain;
            this.addLog(`${'⭐'.repeat(unit.veteranLevel)} ${unit.name} is now ${['a VETERAN', 'ELITE', 'LEGENDARY'][unit.veteranLevel - 1]}!`, 'info');
        }
    }

    // ===== RESCUE =====
    dropCarried(unit) {
        const carried = unit.carryingId && this.findUnit(unit.carryingId);
        if (carried) carried.draggedBy = null;
        unit.carryingId = null;
    }

    processDownedUnits() {
        for (const unit of this.state.battleUnits.filter(u => u.alive && u.downed && !this.fallen[u.side])) {
            const stats = this.armyStats[unit.side];
            if (++unit.downedTurns > (unit.isHero ? 16 : 12)) { this.killUnit(unit, 'bled out...'); continue; }

            const near = (list, r) => list.some(s => this.allied(s.side, unit.side) && this.getDistance(s, unit) <= r);
            const medics = this.getAllies(unit).filter(u => u.role === 'healer' || u.healPower > 0);
            const care = (near(this.camps, 3) ? 8 : 0) + (near(this.tents, 2) ? 4 : 0) + (near(medics, 2) ? 7 : 0);
            if (!care || stats.supply < 20 || stats.resources < 1 || stats.isRouting) continue;
            stats.resources -= 1;
            unit.reviveProgress += care;
            const needed = Math.floor(unit.maxHp * 0.4);
            if (unit.reviveProgress < needed) continue;
            const spot = this.freeTileNear(unit, unit.x, unit.y, 3);
            if (!spot) continue;
            const rescuer = unit.draggedBy && this.findUnit(unit.draggedBy);
            if (rescuer) rescuer.carryingId = null;
            Object.assign(unit, { downed: false, draggedBy: null, hp: needed, x: spot.x, y: spot.y });
            this.setOccupied(unit);
            this.event('heal', unit, { amount: needed });
            this.addLog(`💚 ${unit.sprite} ${unit.name} is back on their feet!`, 'heal');
            this.changeMorale(unit.side, unit.isHero ? 6 : 2);
        }
    }

    freeTileNear(unit, x, y, radius) {
        let best = null, bestD = Infinity;
        for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
            const d = Math.abs(dx) + Math.abs(dy), nx = x + dx, ny = y + dy;
            if (d < bestD && this.isValidPosition(nx, ny) && !this.getOccupant(nx, ny) && this.getMovementCost(unit, nx, ny) < 100) {
                best = { x: nx, y: ny }; bestD = d;
            }
        }
        return best;
    }

    // ===== ABILITIES =====
    // Returns true if the unit spent its action on an ability.
    tryAbility(unit, enemy, moved) {
        if (!unit.abilities.length || this.armyStats[unit.side].supply < 20 || unit.embarked) return false;
        const dist = this.getDistance(unit, enemy);
        for (const a of unit.abilities) {
            if (a.currentCooldown > 0 || a.prepTime && moved || this.rand() < 0.35) continue;
            const range = a.range || unit.range || 1;
            if (a.heal) {
                const ally = [unit, ...this.getAllies(unit)].filter(u => u.hp < u.maxHp * 0.6 && this.getDistance(unit, u) <= range)
                    .sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
                if (!ally) continue;
                this.heal(unit, ally, a.heal + (unit.healPower || 0), a.name);
            } else if (a.summon) {
                if (dist > 8 || !this.summonUnit(unit, a)) continue;
            } else if (a.stealth) {
                if (unit.stealthed || dist < 3 || dist > 10) continue;
                unit.stealthed = true;
                unit.stealthDuration = a.duration || 3;
                this.addLog(`👤 ${unit.name} vanishes! (${a.name})`, 'ability');
            } else if (a.buff) {
                if (dist > 6) continue;
                const allies = this.getAllies(unit).filter(u => this.getDistance(unit, u) <= (a.aoeRange || 4));
                const targets = a.teamWide ? [unit, ...allies] : a.targetAlly && allies[0] ? [allies.sort((p, q) => q.attack - p.attack)[0]] : [unit];
                const bonus = { name: a.name, attackBonus: a.attackBonus || 0, defenseBonus: a.defenseBonus || 0, speedBonus: a.speedBonus || 0 };
                if (!bonus.attackBonus && !bonus.defenseBonus && !bonus.speedBonus) bonus.defenseBonus = 10; // dodge, reflect, counter...
                targets.forEach(t => {
                    t.buffs.push({ ...bonus, duration: (a.duration || 3) + 1 });
                    if (a.hpBonus) t.hp = Math.min(t.maxHp, t.hp + a.hpBonus);
                });
                this.addLog(`✨ ${unit.name} uses ${a.name}!`, 'ability');
            } else if (a.debuff || a.control || a.reveal) {
                if (dist > range) continue;
                const targets = a.aoe ? this.getEnemies(unit).filter(e => this.getDistance(enemy, e) <= a.aoe) : [enemy];
                targets.forEach(t => { this.applyDebuff(t, a); t.stealthed = false; });
                this.addLog(`🌀 ${unit.name} uses ${a.name} on ${enemy.name}!`, 'ability');
            } else if (a.damage) {
                if (dist > range) continue;
                this.damageAbility(unit, enemy, a);
            } else continue;

            a.currentCooldown = a.cooldown || 3;
            this.event('ability', unit);
            return true;
        }
        return false;
    }

    applyDebuff(target, a) {
        const d = {
            name: a.name, duration: (a.duration || 2) + 1,
            attackDebuff: a.attackDebuff || 0, defenseDebuff: a.defenseDebuff || (a.armorShred ? 8 : 0), speedDebuff: a.speedDebuff || 0,
            stun: !!(a.stun || a.control || a.grab), confuse: !!(a.confuse || a.terrify),
            dot: a.dot || a.bleed ? (typeof a.dot === 'number' ? a.dot : 6) : 0
        };
        if (d.stun) d.duration = 2;
        if (d.attackDebuff || d.defenseDebuff || d.speedDebuff || d.stun || d.confuse || d.dot) target.debuffs.push(d);
    }

    damageAbility(unit, enemy, a) {
        const spot = { x: enemy.x, y: enemy.y };
        const targets = a.aoe ? this.getInBlast(unit).filter(e => this.getDistance(spot, e) <= a.aoe) : [enemy];
        if (this.getDistance(unit, enemy) > 1) this.projectile(unit, enemy, a);
        let total = 0;
        for (const t of targets) {
            const hits = Number(a.multiHit) || 1;
            let sum = 0, crit = false;
            for (let i = 0; i < hits; i++) {
                const r = this.calculateDamage(unit, t, a);
                sum += hits > 1 ? r.damage * 0.5 : r.damage;
                crit ||= r.isCrit;
            }
            sum = Math.max(1, Math.floor(t === enemy ? sum : sum * 0.6));
            total += sum;
            this.applyDebuff(t, a);
            this.hurt(t, sum, unit, { isCrit: crit });
        }
        unit.stealthed = false;
        this.addLog(`💥 ${unit.name} uses ${a.name} on ${enemy.name}${targets.length > 1 ? ` and ${targets.length - 1} more` : ''} for ${total}!`, 'ability');
        if (a.lifesteal) this.heal(unit, unit, Math.floor(total * a.lifesteal / 100), a.name);
        if (a.selfDamage) unit.hp = Math.max(1, unit.hp - (Number(a.selfDamage) || 10));
    }

    heal(unit, target, amount, name) {
        const healed = Math.min(amount, target.maxHp - target.hp);
        if (healed <= 0) return;
        target.hp += healed;
        this.event('heal', target, { amount: healed });
        this.addLog(`💚 ${unit.name} heals ${target.name} for ${healed}!${name ? ` (${name})` : ''}`, 'heal');
    }

    summonUnit(summoner, a) {
        const data = SUMMONS[a.summon];
        if (!data) return false;
        let made = 0;
        for (let i = 0; i < (a.count || 1); i++) {
            const spot = this.freeTileNear({ ...data, side: summoner.side }, summoner.x, summoner.y, 3);
            if (!spot) break;
            const unit = { ...data, ...spot, id: `summon_${this.state.turn}_${this.state.battleUnits.length}`, side: summoner.side, role: 'summon', maxHp: data.hp, alive: true, isSummon: true, summonDuration: data.duration, abilities: [], healPower: 0 };
            this.initUnit(unit);
            this.state.battleUnits.push(unit);
            made++;
        }
        if (made) this.addLog(`🌀 ${summoner.name} summons ${made}x ${data.name}!`, 'ability');
        return made > 0;
    }

    // ===== UNIT AI =====
    processUnit(unit) {
        unit.turnsAlive++;
        const stats = this.armyStats[unit.side], weather = this.getWeatherEffects();
        unit.abilities.forEach(a => { if (a.currentCooldown > 0) a.currentCooldown--; });

        const dot = this.sum(unit.debuffs, 'dot');
        const stunned = unit.debuffs.some(d => d.stun) || (unit.debuffs.some(d => d.confuse) && this.rand() < 0.5);
        unit.movementRemaining = Math.max(0.5, unit.maxMovement + (this.sum(unit.buffs, 'speedBonus') - this.sum(unit.debuffs, 'speedDebuff')) / 2);
        if (unit.movement === 'flying' && weather.flyingBonus) unit.movementRemaining *= weather.flyingBonus;
        if (weather.speedPenalty) unit.movementRemaining *= weather.speedPenalty;
        for (const list of ['buffs', 'debuffs']) unit[list] = unit[list].filter(b => --b.duration > 0);
        if (dot) { this.hurt(unit, dot, null); if (!this.isActive(unit)) return; }

        if (unit.isSummon && --unit.summonDuration <= 0) {
            unit.alive = false;
            this.clearOccupied(unit);
            this.addLog(`${unit.name} fades away...`, 'info');
            return;
        }
        if (unit.role === 'submarine') unit.stealthed = this.state.turn - unit.lastAttackTurn > 2;
        else if (unit.stealthed && --unit.stealthDuration <= 0) unit.stealthed = false;

        if (unit.hp < unit.maxHp && stats.supply >= 20) {
            const atCamp = this.camps.some(c => this.allied(c.side, unit.side) && this.getDistance(unit, c) <= 3);
            if (atCamp && this.state.turn - unit.lastDamageTurn > 1) unit.hp = Math.min(unit.maxHp, unit.hp + 4);
        }
        if (stunned) return;
        if (stats.isRouting) return this.flee(unit);
        if (this.shouldRetreat(unit)) {
            const camp = this.nearestCamp(unit) || this.zoneCenter(unit.side);
            if (this.moveToward(unit, camp.x, camp.y)) return;
        }
        if (unit.role === 'healer' || unit.healPower > 0) return this.processMedic(unit);
        this.processFighter(unit);
    }

    nearestCamp(unit) {
        return this.camps.filter(c => c.side === unit.side).sort((a, b) => this.getDistance(unit, a) - this.getDistance(unit, b))[0];
    }

    shouldRetreat(unit) {
        if (unit.isHero || this.armyStats[unit.side].isLastStand) return (unit.isRetreating = false);
        const hp = unit.hp / unit.maxHp;
        if (unit.isRetreating) {
            if (hp > 0.5 || this.rand() < 0.1) unit.isRetreating = false;
        } else if (hp < 0.25 && this.rand() < 0.5 - this.armyStats[unit.side].morale / 250) {
            unit.isRetreating = true;
            this.addLog(`🏃 ${unit.name} falls back!`, 'info');
        }
        return unit.isRetreating;
    }

    // Broken armies run for their own map edge; whoever reaches it escapes.
    flee(unit) {
        const c = this.zoneCenter(unit.side), { width, height } = this.map;
        const horizontal = Math.abs(c.x - (width - 1) / 2) / width >= Math.abs(c.y - (height - 1) / 2) / height;
        const edge = (x, y) => horizontal ? (c.x < width / 2 ? x : width - 1 - x) : (c.y < height / 2 ? y : height - 1 - y);
        if (edge(unit.x, unit.y) > 0) {
            const paths = this.buildPathMap(unit, true);
            const k = this.bestTile(unit, paths, (x, y, cost) => edge(x, y) * 4 + cost);
            if (k < 0 || !this.walkTo(unit, paths, k)) { // cornered
                const foe = this.getEnemies(unit).find(e => this.getDistance(unit, e) <= 1);
                if (foe) this.attack(unit, foe);
            }
        }
        if (edge(unit.x, unit.y) === 0) {
            unit.alive = false;
            unit.fled = true;
            this.dropCarried(unit);
            this.clearOccupied(unit);
            this.event('fled', unit);
            this.addLog(`🏳️ ${unit.name} fled the field`, 'info');
        }
    }

    processMedic(unit) {
        const danger = this.getEnemies(unit).some(e => this.getDistance(unit, e) <= 4);
        if (unit.carryingId) {
            const camp = this.nearestCamp(unit) || this.zoneCenter(unit.side);
            if (!danger || this.getDistance(unit, camp) <= 2) this.dropCarried(unit);
            else { this.moveToward(unit, camp.x, camp.y); return; }
        }
        const allies = this.getAllies(unit);
        const wounded = allies.filter(a => a.hp < a.maxHp * 0.75 && !this.isNaval(a))
            .sort((a, b) => a.hp / a.maxHp + this.getDistance(unit, a) * 0.05 - b.hp / b.maxHp - this.getDistance(unit, b) * 0.05)[0];
        const down = this.state.battleUnits.filter(u => this.allied(u.side, unit.side) && !this.fallen[u.side] && u.alive && u.downed && !u.draggedBy)
            .sort((a, b) => this.getDistance(unit, a) - this.getDistance(unit, b))[0];
        const range = unit.range || 3;

        const patient = down && (!wounded || this.getDistance(unit, down) < 6) ? down : wounded;
        if (patient && this.getDistance(unit, patient) > (patient === down ? 1 : range)) this.moveToward(unit, patient.x, patient.y);
        if (down && patient === down && this.getDistance(unit, down) <= 1 && danger) {
            unit.carryingId = down.id;
            down.draggedBy = unit.id;
            this.addLog(`🩸 ${unit.name} drags ${down.name} to safety!`, 'info');
            return;
        }
        if (wounded && this.getDistance(unit, wounded) <= range && this.armyStats[unit.side].supply > 5) {
            this.heal(unit, wounded, 8 + Math.floor((unit.healPower || 0) * 0.6));
            return;
        }
        if (!patient) {
            // keep up with the nearest fighters
            const fighters = allies.filter(a => a.role !== 'healer' && !this.isNaval(a));
            const lead = fighters.sort((a, b) => this.getDistance(unit, a) - this.getDistance(unit, b))[Math.min(2, fighters.length - 1)];
            if (lead && this.getDistance(unit, lead) > 2) { this.moveToward(unit, lead.x, lead.y); return; }
        }
        const foe = this.getEnemies(unit).find(e => this.canTarget(unit, e) && this.getDistance(unit, e) <= this.getRange(unit));
        if (foe) this.attack(unit, foe);
        else if (!patient) this.buildTent(unit);
    }

    processFighter(unit) {
        let paths = this.buildPathMap(unit, unit.embarked);
        let pick = this.chooseTarget(unit, paths);
        if (!pick && LAND_MOVEMENT.includes(unit.movement)) {
            const crossing = this.crossWater(unit);
            if (crossing?.acted) return;
            if (crossing && this.armyStats[unit.side].phase === 'attack') ({ paths, pick } = crossing);
        }
        if (!pick) {
            unit.isBlocked = ++unit.blockedTurns > 2;
            const foe = this.getEnemies(unit).filter(e => this.canTarget(unit, e) || !e.stealthed).sort((a, b) => this.getDistance(unit, a) - this.getDistance(unit, b))[0];
            const wait = this.armyStats[unit.side].phase === 'defend' || !foe || !this.moveToward(unit, foe.x, foe.y);
            if (wait && !this.buildCamp(unit)) this.fortify(unit);
            return;
        }

        const { enemy, tile, cost } = pick;
        if (this.armyStats[unit.side].phase === 'defend' && !this.shouldSally(unit, enemy, cost)) {
            if (!this.holdGround(unit, paths)) this.fortify(unit);
            return;
        }

        let moved = false;
        if (this.getDistance(unit, enemy) > this.getRange(unit) || (this.getRange(unit) > 2 && cost > 0 && cost <= unit.movementRemaining && !unit.isFortified)) {
            if (cost > unit.maxMovement * 2 && this.buildCamp(unit)) return;
            moved = this.walkTo(unit, paths, tile, this.formationLimit(unit, cost));
        }
        if (this.tryAbility(unit, enemy, moved)) return;
        if (this.getDistance(unit, enemy) <= this.getRange(unit)) { this.attack(unit, enemy); return; }
        // Could not get there: hit anyone in reach instead.
        const near = this.getEnemies(unit).find(e => this.canTarget(unit, e) && this.getDistance(unit, e) <= this.getRange(unit));
        if (near) this.attack(unit, near);
        else this.finishOff(unit);
    }

    // Fast units wait for the rest of the army until the enemy is close.
    formationLimit(unit, cost) {
        if (unit.isSummon || this.isNaval(unit) || cost <= unit.maxMovement + 2) return Infinity;
        const foe = this.rivalCenter(unit.side);
        const army = this.getActiveUnits(unit.side).filter(u => !this.isNaval(u));
        const average = army.reduce((s, u) => s + this.getDistance(u, foe), 0) / army.length;
        return this.getDistance(unit, foe) < average - 0.5 ? 1 : Infinity;
    }

    // Defenders leave their positions to strike, to help, or when shelled from afar.
    shouldSally(unit, enemy, cost) {
        if (this.siegeState.phase === 'assault' || this.isNaval(unit)) return true;
        if (this.getDistance(unit, enemy) <= this.getRange(unit)) return true;
        if (cost <= unit.movementRemaining) return true;
        if (this.state.turn - unit.lastDamageTurn <= 2) return true;
        return cost <= unit.maxMovement + 7 && this.getAllies(unit).some(a => this.getDistance(unit, a) <= 7 && this.state.turn - a.lastDamageTurn <= 2);
    }

    // Shift to better cover nearby. Returns true if the unit moved.
    holdGround(unit, paths) {
        if (unit.isFortified || this.isNaval(unit)) return false;
        const here = this.getTerrainAt(unit.x, unit.y).defenseBonus || 0;
        const k = this.bestTile(unit, paths, (x, y, c) => c > unit.movementRemaining ? Infinity : c * 0.5 - (this.getTerrainAt(x, y).defenseBonus || 0));
        if (k < 0 || k === paths.start) return false;
        const x = k % this.map.width, y = Math.floor(k / this.map.width);
        return (this.getTerrainAt(x, y).defenseBonus || 0) > here + 4 && this.walkTo(unit, paths, k);
    }

    finishOff(unit) {
        const body = this.state.battleUnits.find(u => this.hostile(u.side, unit.side) && u.alive && u.downed && this.getDistance(unit, u) <= 1);
        if (!body || this.rand() > 0.35) return;
        this.event('attack', unit);
        this.killUnit(body, `is finished off by ${unit.name}`);
    }

    // ===== TURN =====
    processTurn() {
        const ended = this.checkEnd();
        if (ended) return ended;

        this.state.turn++;
        this.turnEvents = [];
        this.quietTurns++;
        this.state.battleUnits.forEach(u => { u.turnPath = [{ x: u.x, y: u.y }]; });

        this.sides.filter(side => !this.fallen[side]).forEach(side => this.updateArmy(side));
        this.updateWeather();
        this.updateSiegeState();
        this.measurePower();

        this.state.battleUnits.filter(u => this.isActive(u))
            .map(unit => ({ unit, roll: (unit.speed || 0) + this.rand() * 6 }))
            .sort((a, b) => b.roll - a.roll)
            .forEach(({ unit }) => { if (this.isActive(unit)) this.processUnit(unit); });

        this.processDownedUnits();
        this.processHazards();
        this.updateControl();
        return null;
    }

    updateArmy(side) {
        const stats = this.armyStats[side];
        const camps = this.camps.filter(c => c.side === side).length;
        const tents = Math.min(4, this.tents.filter(t => t.side === side).length);
        stats.supply = clamp(stats.supply - 0.7 + camps * 0.4 + tents * 0.05, 0, 100);
        stats.resources = Math.min(150, stats.resources + camps * 1.5);
        if (stats.supply < 20 && !stats.isRouting) stats.morale = Math.max(0, stats.morale - 0.8);

        if (stats.morale <= 0 && !stats.isRouting) {
            stats.isRouting = true;
            stats.isLastStand = false;
            stats.routTurns = 0;
            this.addLog(`🏃 SIDE ${side}'S MORALE COLLAPSED! The army is ROUTING!`, 'death');
        } else if (stats.isRouting && ++stats.routTurns === 4 && !stats.hasRallied) {
            stats.hasRallied = true; // one chance only
            const heroes = this.getActiveUnits(side).filter(u => u.isHero).length;
            const chance = (stats.supply >= 20 ? 0.15 : 0) + Math.min(0.3, heroes * 0.1) + (camps ? 0.1 : 0);
            if (this.rand() < chance) {
                stats.isRouting = false;
                stats.isLastStand = true;
                stats.morale = 35;
                this.addLog(`⚔️ SIDE ${side} RALLIES for a LAST STAND!`, 'info');
            }
        }
    }

    updateSiegeState() {
        const s = this.siegeState;
        if (this.quietTurns > 8) {
            if (s.phase !== 'assault') this.addLog('🔥 Everyone loses patience: ALL-OUT ASSAULT!', 'info');
            s.phase = 'assault';
        } else if (s.phase !== 'assault' && this.state.turn > 1) {
            s.phase = this.quietTurns > 4 && this.state.turn > 12 ? 'stalemate' : 'combat';
        }
        if (s.phase === 'assault') this.sides.forEach(side => { this.armyStats[side].phase = 'attack'; });
    }

    processHazards() {
        const lightning = this.getWeatherEffects().lightningChance || 0;
        for (const unit of this.state.battleUnits.filter(u => this.isActive(u))) {
            const terrain = this.getTerrainAt(unit.x, unit.y);
            const safe = ['flying', 'ethereal', 'naval', 'swimming', 'amphibious'].includes(unit.movement);
            if (terrain.damage && !safe && terrain.name !== 'Water') this.hurt(unit, terrain.damage, null);
            if (lightning && this.isActive(unit) && this.rand() < lightning) {
                this.addLog(`⚡ Lightning strikes ${unit.name}!`, 'attack');
                this.hurt(unit, this.randInt(10, 24), null);
            }
        }
    }

    strength(side) {
        return this.getActiveUnits(side).reduce((s, u) => s + u.hp * (this.isNaval(u) ? 0.5 : 1), 0) + this.getGroundHeld()[side] * 5;
    }

    knockOut(side, how) {
        this.fallen[side] = `Side ${side}${how}`;
        this.addLog(`🏴 Side ${side}${how}`, 'death');
        for (const u of this.getActiveUnits(side)) {
            u.alive = false;
            u.fled = true;
            this.dropCarried(u);
            this.clearOccupied(u);
            this.event('fled', u);
        }
    }

    // The battle is over when no two standing sides are rivals.
    checkEnd() {
        let reason = 'There was nobody left to fight!';
        for (const side of this.sides.filter(s => !this.fallen[s])) {
            const mine = this.getActiveUnits(side);
            if (!mine.length) {
                const fled = this.state.battleUnits.some(u => u.side === side && u.fled);
                this.knockOut(side, fled ? ' routed and fled the battlefield!' : ' has no combat-ready units remaining!');
                reason = this.fallen[side];
                continue;
            }
            // A fleet alone cannot hold ground.
            const fleetOnly = mine.every(u => this.isNaval(u)) && this.getEnemies(mine[0]).some(u => !this.isNaval(u));
            this.fleetOnlyTurns[side] = fleetOnly ? this.fleetOnlyTurns[side] + 1 : 0;
            if (this.fleetOnlyTurns[side] > 12) {
                this.knockOut(side, `'s landing force is gone and its fleet withdrew!`);
                reason = this.fallen[side];
            }
        }
        const standing = this.sides.filter(s => !this.fallen[s]), contenders = standing.filter(s => this.involved.has(s));
        const name = list => (list.length > 1 ? `Sides ${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : `Side ${list[0]}`);
        const win = (winners, why) => {
            // Friends share the win even if their own army was lost getting there.
            const friends = this.sides.filter(s => this.involved.has(s) && !winners.includes(s) && this.fallen[s] && winners.some(w => this.allied(s, w)));
            winners = [...winners, ...friends].sort((a, b) => this.strength(b) - this.strength(a));
            return { winner: winners[0] || null, winners, reason: why };
        };
        if (!standing.some(a => standing.some(b => this.hostile(a, b)))) {
            const result = win(contenders, reason);
            if (standing.length) this.shareOut(standing);
            return result;
        }

        const stuck = this.quietTurns >= 25;
        if (this.state.turn < this.turnLimit && !stuck) return null;
        const when = stuck ? (this.sides.length > 2 ? 'The armies fought to a standstill' : 'Both armies fought to a standstill') : 'Night fell';
        // Out of time: surviving defenders have held; otherwise the strongest alliance wins.
        const holding = contenders.filter(s => this.defenders.includes(s)), pool = holding.length ? holding : contenders;
        let best = null, bestStrength = -1;
        for (const side of pool) {
            const group = contenders.filter(s => this.allied(s, side)), total = group.reduce((t, s) => t + this.strength(s), 0);
            if (total > bestStrength) { bestStrength = total; best = group; }
        }
        return win(best, `${when}: ${name(best)} ${holding.length ? 'held the field' : best.length > 1 ? 'were left in the stronger position' : 'was left in the stronger position'}!`);
    }

    // Beaten armies lose their ground to whoever is strongest there.
    shareOut(sides) {
        for (let y = 0; y < this.map.height; y++) for (let x = 0; x < this.map.width; x++) {
            const holder = this.holderOf(x, y, sides);
            if (holder) this.sides.forEach(s => { this.control[s][y][x] = s === holder ? 1 : 0; });
        }
    }

    // ===== LOG, EVENTS, STATS =====
    addLog(message, type) {
        this.logs.push({ turn: this.state.turn, message, type });
        if (this.logs.length > 300) this.logs.shift();
    }

    event(type, unit, extra = {}) { this.turnEvents.push({ type, unitId: unit.id, x: unit.x, y: unit.y, ...extra }); }

    projectile(from, to, ability = null) {
        const text = `${ability?.type || ''} ${ability?.name || ''} ${from.name || ''}`.toLowerCase();
        const kind = this.isNaval(from) || from.role === 'siege' ? 'cannonball'
            : /fire|flame|dragon|lava/.test(text) ? 'fire'
            : /gun|laser|rifle|robot|bullet/.test(text) ? 'bullet'
            : from.role === 'mage' || /arcane|magic|dark|holy|lightning|ice|curse|spirit/.test(text) ? 'magic' : 'arrow';
        this.turnEvents.push({ type: 'projectile', fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, kind });
    }

    getStats() {
        const ground = this.getGroundHeld();
        const side = s => {
            const all = this.state.battleUnits.filter(u => u.side === s && !u.isSummon);
            const active = all.filter(u => this.isActive(u)), army = this.armyStats[s];
            return {
                total: this.startCount[s], alive: active.length,
                downed: all.filter(u => u.alive && u.downed).length,
                fled: all.filter(u => u.fled).length,
                killed: all.filter(u => !u.alive && !u.fled).length,
                totalHp: active.reduce((t, u) => t + u.hp, 0),
                maxHp: all.reduce((t, u) => t + u.maxHp, 0),
                supply: Math.round(army.supply), morale: Math.round(army.morale), resources: Math.round(army.resources),
                isRouting: army.isRouting, isLastStand: army.isLastStand, ground: ground[s],
                phase: army.phase, fallen: !!this.fallen[s]
            };
        };
        return { sides: this.bySide(side), weather: this.getWeatherEffects() };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { BattleEngine, NAVAL_ROLES };
}
