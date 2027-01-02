// Runs automatic battles and checks the rules still hold. Usage: node tools/tests/test-battle-simulator.cjs [battles per map]
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(['maps', 'data', 'engine'].map(f => fs.readFileSync(path.join(__dirname, '../../Reputation-Matrix2/app/pages/standalone/simulator', f + '.js'), 'utf8')).join('\n')
    + '\n;this.G = { FACTIONS, MAPS, UNIT_ROLES, BattleEngine, NAVAL_ROLES };', ctx);
const { FACTIONS, MAPS, UNIT_ROLES, BattleEngine, NAVAL_ROLES } = ctx.G;
const MIX = ['infantry', 'ranged', 'infantry', 'cavalry', 'heavy', 'infantry', 'ranged', 'healer', 'infantry', 'scout'];
const MOVE = { cavalry: 'mounted', heavy: 'heavy', siege: 'heavy' };

function random(seed) {
    return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

function fight(map, seed, setup = {}, size = { A: 20, B: 20 }, ships = []) {
    const r = random(seed), units = [];
    for (const side of 'AB') {
        const z = map[`side${side}Zone`], e = map[`side${side === 'A' ? 'B' : 'A'}Zone`], tiles = [];
        for (let y = z.y1; y <= z.y2; y++) for (let x = z.x1; x <= z.x2; x++) {
            tiles.push({ x, y, code: map.terrain[y][x], k: Math.abs(x - (e.x1 + e.x2) / 2) + Math.abs(y - (e.y1 + e.y2) / 2) + r() * 8 });
        }
        tiles.sort((a, b) => a.k - b.k);
        const roles = [...Array.from({ length: size[side] }, (_, i) => MIX[i % 10]), ...ships];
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
    return { winner: result?.winner, turns: state.turn, routed: /routed/.test(result?.reason), hash: JSON.stringify(units.map(u => [u.x, u.y, u.hp])) };
}

const perMap = Number(process.argv[2]) || 3;
let failed = false;
function check(name, ok, detail) { failed ||= !ok; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); }
function series(setup, size, ships, maps = MAPS, firstSeed = 1000) {
    const all = maps.flatMap(m => Array.from({ length: perMap }, (_, i) => fight(m, firstSeed + i * 7919 + m.id.length * 31, setup, size, ships)));
    const share = f => Math.round(all.filter(f).length / all.length * 100);
    return { a: share(r => r.winner === 'A'), ended: share(r => r.winner), routed: share(r => r.routed), turns: Math.round(all.reduce((s, r) => s + r.turns, 0) / all.length) };
}

const COAST = MAPS.filter(m => m.terrain.join('').split('w').length > 60);
const SERIES = {
    even: () => series({ attacker: 'both' }),
    even2: () => series({ attacker: 'both' }, undefined, undefined, MAPS, 900001),   // second sample: fairness needs more battles
    attack: () => series({ attacker: 'A' }),
    hungry: () => series({ attacker: 'both', A: { supply: 30 } }),
    shaky: () => series({ attacker: 'both', A: { morale: 40 } }),
    sea: () => series({ attacker: 'both' }, undefined, ['warship', 'transport', 'submarine'], COAST),
    landing: () => series({ attacker: 'A' }, { A: 30, B: 20 }, ['warship', 'warship', 'transport'], COAST)
};

// Each series runs in its own process, four at a time.
async function runAll() {
    const { promisify } = require('util'), run = promisify(require('child_process').execFile);
    const names = Object.keys(SERIES), out = {};
    await Promise.all([1, 2, 3, 4].map(async () => {
        for (let n; (n = names.shift());) out[n] = JSON.parse((await run(process.execPath, [__filename, String(perMap), n])).stdout);
    }));
    return out;
}

async function main() {
    check('same seed, same battle', fight(MAPS[12], 5).hash === fight(MAPS[12], 5).hash, 'replay matches');
    check('map rows are square', MAPS.every(m => m.terrain.length === m.height && m.terrain.every(r => r.length === m.width)), `${MAPS.length} maps`);
    const { even, even2, attack, hungry, shaky, sea, landing } = await runAll();
    check('every battle ends', even.ended === 100, `${even.ended}%, about ${even.turns} turns`);
    const fair = Math.round((even.a + even2.a) / 2);
    check('equal armies are fair', fair >= 40 && fair <= 60, `side A wins ${fair}%`);
    check('armies can rout', even.routed >= 15, `${even.routed}% end in a rout`);
    check('attack vs defence', attack.a >= 35 && attack.a <= 60, `attacker wins ${attack.a}%`);
    check('low supply hurts', hungry.a <= fair - 15, `30% supply wins ${hungry.a}%`);
    check('low morale hurts', shaky.a <= fair - 15, `40% morale wins ${shaky.a}%`);
    check('coastal battles end', sea.ended === 100, `${COAST.length} maps, side A wins ${sea.a}%`);
    check('a bigger force can land', landing.a >= 40, `30 v 20 attacker wins ${landing.a}%`);
    process.exit(failed ? 1 : 0);
}

if (process.argv[3]) console.log(JSON.stringify(SERIES[process.argv[3]]()));
else main();
