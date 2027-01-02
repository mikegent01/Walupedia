// Runs automatic battles and checks the rules still hold. Usage: node tools/tests/test-battle-simulator.cjs [battles per map]
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(['maps', 'data', 'sides', 'engine'].map(f => fs.readFileSync(path.join(__dirname, '../../Reputation-Matrix2/app/pages/standalone/simulator', f + '.js'), 'utf8')).join('\n')
    + '\n;this.G = { FACTIONS, MAPS, UNIT_ROLES, BattleEngine, NAVAL_ROLES, layoutZones, sideId };', ctx);
const { FACTIONS, MAPS, UNIT_ROLES, BattleEngine, NAVAL_ROLES, layoutZones, sideId } = ctx.G;
const MIX = ['infantry', 'ranged', 'infantry', 'cavalry', 'heavy', 'infantry', 'ranged', 'healer', 'infantry', 'scout'];
const MOVE = { cavalry: 'mounted', heavy: 'heavy', siege: 'heavy' };

function random(seed) {
    return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

function fight(map, seed, setup = {}, size = { A: 20, B: 20 }, ships = []) {
    const r = random(seed), units = [];
    const sides = setup.sides || ['A', 'B'], zones = layoutZones(map, sides.length);
    for (const [n, side] of sides.entries()) {
        // Front rank faces the other side, or the middle of the map when there are several.
        const z = zones[n], e = sides.length === 2 ? zones[1 - n] : { x1: 0, x2: map.width - 1, y1: 0, y2: map.height - 1 }, tiles = [];
        for (let y = z.y1; y <= z.y2; y++) for (let x = z.x1; x <= z.x2; x++) {
            tiles.push({ x, y, code: map.terrain[y][x], k: Math.abs(x - (e.x1 + e.x2) / 2) + Math.abs(y - (e.y1 + e.y2) / 2) + r() * 8 });
        }
        tiles.sort((a, b) => a.k - b.k);
        const roles = [...Array.from({ length: size[side] || 20 }, (_, i) => MIX[i % 10]), ...ships];
        roles.forEach((role, i) => {
            const naval = NAVAL_ROLES.includes(role), d = UNIT_ROLES[role];
            const at = tiles.findIndex(t => naval ? t.code === 'w' : !'wlv'.includes(t.code));
            if (at < 0) return;
            const [t] = tiles.splice(at, 1);
            units.push({ id: side + i, name: role, sprite: '', side, role, isHero: false, x: t.x, y: t.y, hp: d.baseHp, maxHp: d.baseHp, attack: d.baseAtk, defense: d.baseDef, speed: d.baseSpd, range: d.baseRange, movement: naval ? 'naval' : MOVE[role] || 'foot', healPower: 0, abilities: [], alive: true });
        });
    }
    const state = { selectedMap: map, battleUnits: units, turn: 0, setup: { seed, ...setup } }, engine = new BattleEngine(state);
    let result = null;
    while (!result && state.turn < 500) {
        result = engine.processTurn();
        const taken = new Set();
        for (const u of units.filter(u => u.alive && !u.downed)) {
            if (taken.has(`${u.x},${u.y}`)) throw new Error(`${map.id}: two units share a tile`);
            taken.add(`${u.x},${u.y}`);
            if (!(u.hp > 0)) throw new Error(`${map.id}: ${u.name} is fighting with ${u.hp} hp`);
        }
    }
    return { ended: !!result, winners: result?.winners || [], winner: result?.winner, turns: state.turn, routed: /routed/.test(result?.reason), hash: JSON.stringify(units.map(u => [u.x, u.y, u.hp])) };
}

const perMap = Number(process.argv[2]) || 3;
let failed = false;
function check(name, ok, detail) { failed ||= !ok; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
function series(setup, size, ships, maps = MAPS, firstSeed = 1000) {
    const runs = maps.flatMap(m => Array.from({ length: perMap }, (_, i) => fight(m, firstSeed + i * 7919 + m.id.length * 31, setup, size, ships)));
    const share = f => Math.round(runs.filter(f).length / runs.length * 100);
    return { a: share(r => r.winner === 'A'), ended: share(r => r.ended), wins: Object.fromEntries((setup.sides || ['A', 'B']).map(s => [s, share(r => r.winners.includes(s))])), together: share(r => r.winners.length > 1), routed: share(r => r.routed), turns: Math.round(runs.reduce((s, r) => s + r.turns, 0) / runs.length) };
}

const all = n => Object.fromEntries(Array.from({ length: 26 }, (_, i) => [sideId(i), n]));
const THREE = { sides: ['A', 'B', 'C'] }, SMALL = all(12), TINY = all(6);
const room = n => MAPS.filter(m => layoutZones(m, n));
const COAST = MAPS.filter(m => m.terrain.join('').split('w').length > 60);
const SERIES = {
    even: () => series({ attacker: 'both' }),
    even2: () => series({ attacker: 'both' }, undefined, undefined, MAPS, 900001),   // second sample: fairness needs more battles
    attack: () => series({ attacker: 'A' }),
    hungry: () => series({ attacker: 'both', A: { supply: 30 } }),
    shaky: () => series({ attacker: 'both', A: { morale: 40 } }),
    sea: () => series({ attacker: 'both' }, undefined, ['warship', 'transport', 'submarine'], COAST),
    three: () => series(THREE, SMALL, undefined, room(3), 5000),
    three2: () => series(THREE, SMALL, undefined, room(3), 700001),
    four: () => series({ sides: ['A', 'B', 'C', 'D'] }, SMALL, undefined, room(4)),
    allies: () => series({ sides: ['A', 'B', 'C'], relations: { 'A|B': 'friendly' } }, SMALL, undefined, room(3)),
    eight: () => series({ sides: Array.from({ length: 8 }, (_, i) => sideId(i)) }, TINY, undefined, room(8)),
    landing: () => series({ attacker: 'A' }, { A: 30, B: 20 }, ['warship', 'warship', 'transport'], COAST)
};

// Each series runs in its own process, leaving a couple of processor cores free.
async function runAll() {
    const { promisify } = require('util'), run = promisify(require('child_process').execFile);
    const names = Object.keys(SERIES), out = {};
    const workers = Math.max(2, Math.min(names.length, require('os').cpus().length - 2));
    await Promise.all(Array.from({ length: workers }, async () => {
        for (let n; (n = names.shift());) out[n] = JSON.parse((await run(process.execPath, [__filename, String(perMap), n])).stdout);
    }));
    return out;
}

// Hand-made fights that check who may hurt whom.
function diplomacy() {
    const map = MAPS.find(m => m.id === 'mushroom_plains');
    const unit = (id, side, x, y, role = 'infantry', extra = {}) => ({ id, name: id, sprite: '', side, role, isHero: false, x, y, hp: 60, maxHp: 60, attack: 25, defense: 5, speed: 5, range: role === 'siege' ? 6 : 1, movement: 'foot', healPower: 0, abilities: [], alive: true, ...extra });
    const battle = (units, relations) => new BattleEngine({ selectedMap: map, battleUnits: units, turn: 0, setup: { seed: 3, sides: ['A', 'B', 'C'], relations } });

    let units = [unit('a', 'A', 10, 6), unit('b', 'B', 11, 6), unit('c', 'C', 25, 6)];
    let engine = battle(units, { 'A|B': 'friendly', 'B|C': 'neutral' });
    for (let i = 0; i < 40 && !engine.processTurn(); i++);
    check('friends never fight', !engine.logs.some(l => /^ a hits  b|^ b hits  a/.test(l.message)) && units[1].hp === 60, 'no friendly hits');

    units = [unit('gun', 'A', 8, 6, 'siege'), unit('b', 'B', 13, 6), unit('c', 'C', 13, 7)];
    engine = battle(units, { 'A|C': 'neutral', 'B|C': 'neutral' });
    const before = engine.relation('A', 'C');
    engine.attack(units[0], units[1]);
    check('stray fire angers neutrals', before === 'neutral' && engine.relation('A', 'C') === 'rival' && engine.relation('B', 'C') === 'neutral', 'A|C neutral, then rival');

    units = [unit('a', 'A', 10, 6, 'infantry', { attack: 200 }), unit('b', 'B', 11, 6, 'infantry', { hp: 5, maxHp: 5 }), unit('c', 'C', 25, 6)];
    engine = battle(units, { 'A|C': 'neutral', 'B|C': 'neutral' });
    let result = null;
    for (let i = 0; i < 40 && !(result = engine.processTurn()); i++);
    check('bystanders do not win', result?.winners.join() === 'A', `winner ${result?.winners}`);
}

async function main() {
    check('same seed, same battle', fight(MAPS[12], 5).hash === fight(MAPS[12], 5).hash, 'replay matches');
    check('map rows are square', MAPS.every(m => m.terrain.length === m.height && m.terrain.every(r => r.length === m.width)), `${MAPS.length} maps`);
    const { even, even2, attack, hungry, shaky, sea, landing, three, three2, four, allies, eight } = await runAll();
    check('every battle ends', even.ended === 100, `${even.ended}%, about ${even.turns} turns`);
    const fair = Math.round((even.a + even2.a) / 2);
    check('equal armies are fair', fair >= 40 && fair <= 60, `side A wins ${fair}%`);
    check('armies can rout', even.routed >= 15, `${even.routed}% end in a rout`);
    check('attack vs defence', attack.a >= 35 && attack.a <= 60, `attacker wins ${attack.a}%`);
    check('low supply hurts', hungry.a <= fair - 15, `30% supply wins ${hungry.a}%`);
    check('low morale hurts', shaky.a <= fair - 15, `40% morale wins ${shaky.a}%`);
    check('coastal battles end', sea.ended === 100, `${COAST.length} maps, side A wins ${sea.a}%`);
    check('a bigger force can land', landing.a >= 40, `30 v 20 attacker wins ${landing.a}%`);

    const even3 = THREE.sides.map(s => Math.round((three.wins[s] + three2.wins[s]) / 2));
    check('three sides fit', room(3).length === MAPS.length, `${room(3).length} of ${MAPS.length} maps (${room(4).length} fit four, ${room(8).length} fit eight)`);
    check('three-way battles end', three.ended === 100 && three2.ended === 100, `about ${three.turns} turns`);
    check('three-way is fair', even3.every(w => w >= 23 && w <= 44), `A ${even3[0]}%, B ${even3[1]}%, C ${even3[2]}%`);
    check('four and eight sides end', four.ended === 100 && eight.ended === 100, `four: ${Object.values(four.wins).join('/')}%, eight: ${Object.values(eight.wins).join('/')}%`);
    check('nobody is hopeless in a four-way', Object.values(four.wins).every(w => w >= 5), 'every side wins at least 5%');
    check('friends win together', allies.wins.A === allies.wins.B && allies.wins.A >= 60, `A+B beat C ${allies.wins.A}%`);
    diplomacy();
    process.exit(failed ? 1 : 0);
}

if (process.argv[3]) console.log(JSON.stringify(SERIES[process.argv[3]]()));
else main();
