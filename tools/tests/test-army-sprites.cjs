// Checks the battle simulator draws a real species for every army type.
// Usage: node tools/tests/test-army-sprites.cjs
//
// The simulator used to draw one generic human for every army, re-tinted with
// the faction colour, so a Toad and a Legion soldier were the same drawing in
// green and grey. army-sprites.js now owns one species per army; this test
// keeps the wiring honest: every faction must name a look, every role that army
// fields must have that look's art, and the renderer must hand the renderer the
// species-qualified key.
const fs = require('fs'), vm = require('vm'), path = require('path');
const DIR = path.join(__dirname, '../../Reputation-Matrix2/app/pages/standalone/simulator');
const ctx = { console, window: {}, Image: function () {}, document: { createElement: () => ({ getContext: () => ({}) }) } };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of ['maps', 'data', 'army-sprites', 'sprites', 'renderer']) {
    const src = fs.readFileSync(path.join(DIR, file + '.js'), 'utf8');
    // The page scripts declare consts; publish the ones this test reads.
    const publish = file === 'data' ? '\n;window.FACTIONS = FACTIONS; window.UNIT_ROLES = UNIT_ROLES;' : '';
    vm.runInContext(src + publish, ctx);
}
const { SPRITES, BattleRenderer, FACTIONS, UNIT_ROLES } = ctx.window;
// engine.js owns the ship list and is not loaded here; the two sets agree.
const NAVAL_ROLES = ['warship', 'transport', 'submarine', 'carrier', 'destroyer'];
const LOOKS = Object.keys(SPRITES.army);
// Ships keep their shared hulls (they are already painted in army colours); every
// body that walks, swims or rides needs its own species drawing.
const NON_SHIP = new Set(Object.keys(UNIT_ROLES).filter(r => !NAVAL_ROLES.includes(r)));

let failed = false;
const check = (name, ok, detail) => { failed ||= !ok; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };

// ---------- the looks ----------
check('every army type has a species', LOOKS.length >= 12, LOOKS.join(', '));
check('no army reuses another army\'s species', new Set(Object.values(FACTIONS).filter(f => f.generics).map(f => f.look)).size === Object.values(FACTIONS).filter(f => f.generics).length,
    `${Object.values(FACTIONS).filter(f => f.generics).length} factions`);

// ---------- each faction fields only art that exists ----------
const missing = [], fallbacks = [];
for (const [id, f] of Object.entries(FACTIONS)) {
    if (!f.generics) continue;
    const look = f.look;
    if (!look) { missing.push(`${id}: no look`); continue; }
    if (!SPRITES.army[look]) { missing.push(`${id}: look "${look}" is not defined`); continue; }
    for (const role of Object.keys(f.generics)) {
        if (!NON_SHIP.has(role)) continue;
        if (!SPRITES.supports(look, role)) fallbacks.push(`${id}/${role}`);
    }
}
check('every faction names a defined look', !missing.length, missing.length ? missing.join('; ') : '12 factions');
check('every troop role has species art', !fallbacks.length, fallbacks.length ? fallbacks.join(', ') : `${[...NON_SHIP].length} roles × ${LOOKS.length} species`);

// ---------- the art itself ----------
const broken = [];
for (const look of LOOKS) for (const role of Object.keys(SPRITES.army[look])) {
    let svg = '';
    try { svg = SPRITES.army[look][role]('#4ade80'); } catch (e) { broken.push(`${look}:${role} threw ${e.message}`); continue; }
    if (!svg || svg.length < 80) broken.push(`${look}:${role} is empty`);
    else if (/undefined|NaN/.test(svg)) broken.push(`${look}:${role} has undefined/NaN coordinates`);
    else if (!/<(path|circle|rect|ellipse)/.test(svg)) broken.push(`${look}:${role} draws no shapes`);
}
check('every sprite is drawable', !broken.length, broken.length ? broken.slice(0, 6).join('; ') : `${LOOKS.length * 12} sprites, no NaN/undefined`);

// Species must actually differ: the same role across armies cannot be the same drawing.
const identical = [];
for (const role of ['infantry', 'ranged', 'heavy', 'cavalry', 'mage']) {
    const seen = new Map();
    for (const look of LOOKS) {
        const art = SPRITES.army[look][role]('#4ade80');
        if (seen.has(art)) identical.push(`${role}: ${seen.get(art)} === ${look}`);
        else seen.set(art, look);
    }
}
check('armies do not share troop art', !identical.length, identical.length ? identical.slice(0, 4).join('; ') : '5 roles × 12 species are all distinct');

// Colour still carries the army: the faction colour must reach the sprite.
const tinted = LOOKS.every(look => SPRITES.army[look].infantry('#123456') !== SPRITES.army[look].infantry('#fedcba'));
check('army colour reaches the art', tinted, 'body colour is a parameter, not baked in');

// ---------- the renderer wiring ----------
const key = BattleRenderer.prototype._spriteKey;
const unit = o => ({ role: 'infantry', isHero: false, isSummon: false, movement: 'foot', ...o });
const cases = [
    ['toad troop', unit({ role: 'infantry', look: 'toad', movement: 'foot' }), 'toad:infantry'],
    ['kremling swimmer', unit({ role: 'swimming', look: 'kremling', movement: 'swimming' }), 'kremling:swimming'],
    ['rakasha horseman', unit({ role: 'cavalry', look: 'rakasha', movement: 'mounted' }), 'rakasha:cavalry'],
    ['dragon flier', unit({ role: 'flying', look: 'dragon', movement: 'flying' }), 'dragon:flying'],
    ['unknown look', unit({ role: 'infantry', look: 'goblin' }), 'infantry'],
    ['no look', unit({ role: 'infantry' }), 'infantry'],
    ['hero keeps hero art', unit({ role: 'hero', look: 'toad', isHero: true }), 'hero'],
    ['summon keeps summon art', unit({ role: 'summon', look: 'wraith', isSummon: true }), 'summon'],
    ['ship keeps its hull', unit({ role: 'warship', look: 'kremling', movement: 'naval' }), 'warship']
];
const wrong = cases.filter(([, u, want]) => key.call({}, u) !== want).map(([name, u, want]) => `${name}: got ${key.call({}, u)}, want ${want}`);
check('renderer draws the species', !wrong.length, wrong.length ? wrong.join('; ') : `${cases.length} keys resolve`);

// Everything the renderer can ask for must rasterise to an <svg>.
const asked = [...new Set([...LOOKS.flatMap(l => Object.keys(SPRITES.army[l]).map(r => `${l}:${r}`)), 'hero', 'summon', 'warship', 'infantry'])]
    .map(k => SPRITES.svg(k, '#4ade80'));
check('every sprite key renders', asked.every(s => /^<svg[^>]*>.*<\/svg>$/.test(s)), `${asked.length} keys → svg`);

process.exit(failed ? 1 : 0);
