# Army sprites: one species per army type, 2027-01-02

The battle simulator (`Reputation-Matrix2/app/pages/standalone/simulator.html`) used to draw
every army from one generic human silhouette, re-tinted with the faction colour: a Toad
militia, an Iron Legion soldier and a Kremling were the same drawing in green, grey and
green again. Each army type now has a species drawing of its own, and the roster lists the
troop you are about to place instead of an emoji.

```
CREATED
  Reputation-Matrix2/app/pages/standalone/simulator/army-sprites.js   312 lines, 12 species × 12 roles = 144 sprites
  tools/tests/test-army-sprites.cjs                                    101 lines, 9 checks
  docs/run-reports/2027-01-02-army-sprites.md                          this report

EDITED
  Reputation-Matrix2/app/pages/standalone/simulator/data.js       +12  `look:` on each faction (12 lines)
  Reputation-Matrix2/app/pages/standalone/simulator/sprites.js    +23  `look:role` resolution, `SPRITES.army`, `SPRITES.supports`
  Reputation-Matrix2/app/pages/standalone/simulator/renderer.js   +24  species-qualified sprite keys, role rules read the bare role
  Reputation-Matrix2/app/pages/standalone/simulator.html          +22  loads army-sprites.js, `unitChip()` roster/tooltip art, `.unit-chip`
```

Generated: none. No data stores, bundles or JSON were rebuilt.

Events filed: none. XP awarded: none.

## What each army type looks like now

| Faction | Species key | Reads as |
|---|---|---|
| The Liberated Toads | `toad` | mushroom cap with red spots, cream face, waistcoat in army colour |
| The Iron Legion | `legion` | full plate, red crest, visor slit, tabard |
| Vigilance Crew | `crew` | tricorn, goggles, coat, boots |
| Mages' Guild | `guild` | deep hood, glowing eyes, rune-trimmed robe |
| Raventree Curse | `wraith` | tattered hovering cloak, no feet, rides a skeletal horse |
| DK Crew | `kong` | brown ape, cream muzzle, long arms, tie; rides a boar |
| Kremling Krew | `kremling` | green crocodile, long snout and teeth, belly plates |
| Peach Loyalists | `loyalist` | white armour with rose tabard, crowned helm, cape |
| Fawful's Forces | `robot` | boxy plate, single red visor, antenna, rivets |
| Koopa Troop | `koopa` | green shell on the back, yellow beaked head, helmet |
| Dragons | `dragon` | scaled snout, horns, tail, belly plates |
| Rakasha Clans | `rakasha` | orange stripes, cream muzzle, fangs, ears; rides a tiger |

Every faction keeps all twelve roles: infantry (sword and round shield), ranged (bow with
arrow), heavy (tower shield and warhammer), healer (cross-staff and kit), mage (orb staff),
scout (dagger and satchel), cavalry (mount, saddle blanket and couched lance), flying
(wings), siege (wheeled ballista in army colours), amphibious and swimming (spear/trident
and water), marine (rifle). Ships keep their shared hulls, already painted per faction.

## How it is wired

- The species lives in `army-sprites.js`, which receives the same shape helpers
  (`p`, `s`, `c`, `d`, `e`, `r`, `b`, `ln`, `rod`, `g`, `mix`, `lit`, `dim`) that
  `sprites.js` uses, so both sets share one house style (64×64 box, feet on y=60, faces
  right, outline `#1b1726`).
- Sprite keys became `look:role` (`toad:infantry`). `sprites.js` resolves them before the
  shared sprites; `SPRITES.supports(look, role)` lets callers ask first.
- `renderer.js` produces the key in `_spriteKey()` and role-based rules (scale, flight,
  naval, corpses) read the bare role through `bareRole()`.
- `data.js` gives each faction a `look`. `addUnit()` copies it onto every generic troop, so
  placement, battle and corpses all draw the species.
- `simulator.html` gained `unitChip()`, which renders `SPRITES.svg('look:role', color)` as a
  data URI: the roster rows and the unit tooltip now show the actual troop instead of 🍄.

## Verification

```
node tools/tests/test-army-sprites.cjs
  PASS  every army type has a species: toad, legion, crew, guild, wraith, kong,
        kremling, loyalist, robot, koopa, dragon, rakasha
  PASS  no army reuses another army's species: 12 factions
  PASS  every faction names a defined look: 12 factions
  PASS  every troop role has species art: 12 roles × 12 species
  PASS  every sprite is drawable: 144 sprites, no NaN/undefined
  PASS  armies do not share troop art: 5 roles × 12 species are all distinct
  PASS  army colour reaches the art: body colour is a parameter, not baked in
  PASS  renderer draws the species: 9 keys resolve
  PASS  every sprite key renders: 148 keys → svg

node tools/tests/test-battle-simulator.cjs 2     19/19 checks pass
  same seed same battle · every battle ends · equal armies are fair (54%)
  armies can rout (57%) · attack vs defence (41%) · low supply hurts (16%)
  low morale hurts (12%) · coastal battles end · a bigger force can land (67%)
  three sides fit · three-way is fair · four and eight sides end · friends win together
  stray fire angers neutrals · bystanders do not win

node --check  each simulator/*.js                          parses
inline <script> of simulator.html extracted and checked   parses (47 KB)
python3 tools/check-page-assets.py                         PASS (118 refs; army-sprites.js resolves)
python3 tools/check-css-coverage.py                        PASS (166 watched classes)
```

Visual review: all 144 sprites were rasterised to a contact sheet (12 species × 12 roles),
a second sheet at battle scale (52 px tiles with side rings), a cavalry-only sheet at
150 px, and the roster chips rebuilt from the exact data URI that `unitChip()` emits.
Fixed during review: kits were not being invoked (all roles looked identical), the round
shield covered the belly, the mage orb sat on the casters' heads, the hammer floated above
the head, cavalry riders were shrunk dolls, and the Kremling rider sank into a same-green
mount (now an outlined army-coloured saddle blanket).

Live DOM smoke (jsdom, `npm install jsdom@26.1.0 --no-save`, not committed): loaded the real
page, picked Liberated Toads vs Iron Legion, added a Toad Militia, a Toad Rider and a Legion
Arbalist, and read the result back —

```
roster chips drawn      9 (every non-ship Toad troop; ships keep the emoji fallback)
units carry look        toad / toad / legion
renderer keys           toad:infantry, toad:cavalry, legion:ranged
each key renders        3/3 <svg>
```

## Not touched

Terrain, props, ships, heroes (named characters keep the gold hero sprite plus their emoji
badge), summons, and the whole tactical-map icon system (`maps/getUnitIcon`), which is a
different surface and was not part of this request.
