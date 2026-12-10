# Run report — the party current-state pass (2026-12-10)

New event-state sprites for the whole player roster, drawn from where each
character actually is in the current filings (2 Aethel, 1040 BF breakfast
beneath the Legionlance; the TOADALNAEC blackout; the Golden Palace raid;
the Sixth Detachment in the Overgrown Manor). Two wrong-subject files were
discovered while sourcing references and are corrected in this round.

## Key findings

- **`event-states/archie-grove-spent.png` was the wrong subject.** The file
  committed as Archie's Grove-spent state (record: "the last big spell,
  spent on shrubbery") contains a Remi image — red hair, sunflower, teal
  dress, a map, starfield backdrop. The 2026-09-20 reshoot used this file
  as an Archie reference; anything generated from it since would inherit the
  drift. Regenerated in place this round.
- **`UpdatedMostuptodateplayer/markop.png` (== `portraits/player/markop.png`
  byte-identical) is not Markop.** It is a white horned beast-warrior — no
  horse body, no horse head — contradicting the record (`race: Centaur
  (Equine-headed…)`) and the registry. Not used as a reference; Markop's
  pass uses `event-states/markop-grove-wounded.png` + `portraits/markop.jpg`
  (the canon centaur). The file itself is left alone — it is the GM's art
  shelf and changing it is the GM's call, not this pass's.
- **The rest of `UpdatedMostuptodateplayer/` checks out** against the record:
  `Remi.png` (== `portraits/player/remi.png`) is on-model Remi;
  `archie.png`, `bowser.png`, `hjumpikbell.png` match their canon leads and
  were used as primary references where present.
- **No grids.** House rule: shared sheets are for background NPCs only
  (`docs/IMAGE_GENERATION_GUIDE.md` §4b — party plates are one plate per
  character). The eight plates were generated as individual calls in two
  parallel batches instead.

## Prompt sheet (written before generation)

House register per `docs/IMAGE_GENERATION_GUIDE.md`: source lines quoted,
must-appear lists traceable to the record, cast named with the portrait each
one is drawn from, style family = the subject's own family.

### Slot 1 — `archie-legionlance-breakfast.png`
- **Source lines:** status `archie_miser` — "at breakfast beneath the
  Legionlance with Remi on 2 Aethel; warns against provoking the Toads,
  carries Remi"; participant role `the_breakfast_stall_and_the_toadalnaec_claim`
  — "Warns Remi to handle X.O.'s staff carefully, counsels restraint,
  inspects the second course for poison… argues with Green T".
- **Must appear:** heavyset older human wizard; black hooded cloak over
  battered dark armour, scorched hem; third eye on forehead; soot/grime from
  the Grove still on him; battered spellbook with crossed-out words and
  hurried circles; plate of food being inspected for poison; morning stall
  steam under a lance-banner.
- **Must NOT appear:** other people; a blazing bush (that is slot 8);
  modern objects; text.
- **Cast:** Archie — refs `UpdatedMostuptodateplayer/archie.png` +
  `portraits/archie.jpg`. **Family:** painterly dark.

### Slot 2 — `remi-legionlance-staff.png`
- **Source lines:** status `remi_akamatsu_full_backstory` — "at breakfast
  beneath the Legionlance on 2 Aethel; retains X.O.'s staff"; role —
  "receives a chocolate wrapper, and stays with the party".
- **Must appear:** chin-length red hair; yellow sunflower behind left ear;
  teal-blue dress (white lace hem, puffed shoulders) — skirt is teal-blue,
  **not beige**; tan leather backpack with two rolled bedrolls; brown laced
  boots; oversized scavenged chain-mail shirt over the torn skirt (grove
  continuity); tall staff with pale glowing crystal (X.O.'s staff);
  chocolate wrapper; full body.
- **Must NOT appear:** shield; musket firing; beige skirt; text.
- **Cast:** Remi — refs `UpdatedMostuptodateplayer/Remi.png` +
  `event-states/remi-airlift-chainmail.png`. **Family:** anime cel.

### Slot 3 — `markop-carrying-rivers.png`
- **Source lines:** role `the_breakfast_stall_and_the_toadalnaec_claim` —
  "Hogties Rivers in the earlier sequence, carries him toward the engine
  room… refuses to surrender Rivers to Bystiall and Hargram"; event title —
  "The Speaker on Markop's Back".
- **Must appear:** centaur with a **horse's head** (never human-headed);
  dapple grey body, blonde mane; battered scorched half-plate, grove
  scratches; a hogtied Toad in a white cap with red spots carried across
  his back; coil of rope; determined jaw; full body, plain backdrop.
- **Must NOT appear:** split skull; Green T; a human head; text.
- **Cast:** Markop (+ Speaker Rivers as payload) — refs
  `event-states/markop-grove-wounded.png` + `portraits/markop.jpg`.
  **Family:** painterly dark, plain backdrop (the subject's own state).

### Slot 4 — `eager-spy-ship.png`
- **Source lines:** role `the_blackout_the_waves_and_the_crooked_tree` —
  "Agrees to spy on Speaker Rivers for unnamed Toad conspirators; leaves
  with Feyward Dan and Spoolo"; status — questioned and released.
- **Must appear:** young Toad; white mushroom cap with red spots; tattered
  olive-green tunic; pale gloves; sandals; short sword; bandage wrap from
  the grove concussion still on the cap; sly creeping stride; full body.
- **Must NOT appear:** dizzy stars (state has moved on); companions;
  text.
- **Cast:** Eager — refs `portraits/eager.png` +
  `event-states/eager-grove-concussed.png`. **Family:** cel cartoon.

### Slot 5 — `dan-blackout-splint.png`
- **Source lines:** role `the_blackout_the_waves_and_the_crooked_tree` —
  "Cannot see during the blackout, bumps into objects, and is required by
  Eager to travel as part of the group"; eventState
  `the_way_i_started_it` — "one arm, the shield, the splinted thumb".
- **Must appear:** Toad paladin; red mushroom cap with **white** spots;
  chainmail hauberk, leather straps; permanent scowl; right thumb
  bandaged and splinted; arms outstretched, eyes squeezed shut, bumping
  blindly; full body.
- **Must NOT appear:** javelin mid-throw (that is the vanguard state);
  barrier wall; normal open eyes; text.
- **Cast:** Dan — refs `portraits/dan_grove_splinted.png` +
  `event-states/dan-grove-vanguard.png`. **Family:** cel cartoon.

### Slot 6 — `bowser-golden-palace-raid.png`
- **Source lines:** role `the_golden_palace_and_the_ink_throat` — "Dropped
  through the roof in a Koopa car, led Paratroopas, Hammer Bros and
  Troopers against the palace, lost the car, escaped by airship".
- **Must appear:** huge broad Koopa; bulky body, spiked shell, thick arms,
  short thick legs; fanged jaw, horns, orange-red mane; iron-and-leather
  war harness; massive iron maul (the reference's weapon); soot and fresh
  scorch marks on the shell; gold-lit smoke and marble rubble; roaring.
- **Must NOT appear:** a Koopa car (he lost it); cartoon proportions;
  text.
- **Cast:** Bowser — ref `UpdatedMostuptodateplayer/bowser.png`.
  **Family:** grimdark painted (the reference's own).

### Slot 7 — `hjumpik-sixth-detachment.png`
- **Source lines:** role `feyward_battalion_of_six_and_the_bait_plan` —
  "Commander, Sixth Detachment / Anvil / Refuser of Shortcuts"; status —
  "commanding a provisional detachment of six inside the Overgrown Manor…
  still carrying Morel's key, Steely's rusted fragments and the OC soul
  ring".
- **Must appear:** stocky warrior in beast-pelt hood over layered furs and
  studded leather; green-swirl bracer motifs; braided beard; heavy axe;
  faintly glowing ring on a finger (OC soul ring); keys and a small brass
  cowbell at the belt; torchlit ruined manor with hanging ivy; full body.
- **Must NOT appear:** a second dwarf (no Red Hjumpik); text.
- **Cast:** Hjumpik — refs `UpdatedMostuptodateplayer/hjumpikbell.png` +
  `portraits/hjumpik.jpg`. **Family:** grimdark painted.

### Slot 8 — `archie-grove-spent.png` (regenerate, wrong-subject fix)
- **Source lines:** eventState note — "Archie's final high-level fireball
  went into a bush, with everyone still surrounded before it and still
  standing after it"; registry grove state — "drained, one blazing bush,
  spider eyes in the smoke".
- **Must appear:** the same canon Archie as slot 1; drained, hand pressed
  to chest; spellbook of crossings-out open; ONE small blazing shrub;
  pairs of glowing spider eyes in the smoke, spiders unharmed; night
  grove, gnarled trees, drifting ash.
- **Must NOT appear:** Remi; a map; a starfield; other people; text.
- **Cast:** Archie — refs `portraits/archie.jpg` +
  `UpdatedMostuptodateplayer/archie.png`. **Family:** painterly dark.

## GENERATED (assets, all AI-generated)

| File | Status | Depicts |
|---|---|---|
| `portraits/player/event-states/archie-legionlance-breakfast.png` | new | Archie at the 2 Aethel breakfast, spellbook, poison-check |
| `portraits/player/event-states/remi-legionlance-staff.png` | new | Remi, chain shirt, X.O.'s staff, chocolate wrapper |
| `portraits/player/event-states/markop-carrying-rivers.png` | new | Markop trotting with hogtied Speaker Rivers on his back |
| `portraits/player/event-states/eager-spy-ship.png` | new | Eager creeping off on the spy assignment, bandage on cap |
| `portraits/player/event-states/dan-blackout-splint.png` | new | Dan groping blind through the blackout, splinted thumb |
| `portraits/player/event-states/bowser-golden-palace-raid.png` | new | Bowser scorched and roaring after the palace raid |
| `portraits/player/event-states/hjumpik-sixth-detachment.png` | new | Hjumpik commanding the Sixth, soul ring lit |
| `portraits/player/event-states/archie-grove-spent.png` | replaced | the bush, burning — wrong-subject fix |

## EDITED

```
CREATED
  Reputation-Matrix2/portraits/player/event-states/archie-legionlance-breakfast.png   new plate, 2.4 MB
  Reputation-Matrix2/portraits/player/event-states/remi-legionlance-staff.png         new plate, 2.1 MB
  Reputation-Matrix2/portraits/player/event-states/markop-carrying-rivers.png         new plate, 2.7 MB
  Reputation-Matrix2/portraits/player/event-states/eager-spy-ship.png                 new plate, 1.1 MB
  Reputation-Matrix2/portraits/player/event-states/dan-blackout-blind.png             new plate, 1.2 MB
  Reputation-Matrix2/portraits/player/event-states/bowser-golden-palace-raid.png      new plate, 2.5 MB
  Reputation-Matrix2/portraits/player/event-states/hjumpik-sixth-detachment.png       new plate, 2.5 MB
  docs/run-reports/2026-12-10-party-current-states.md                                 this report

EDITED
  Reputation-Matrix2/portraits/player/event-states/archie-grove-spent.png   REPLACED (wrong-subject fix, 2.4 MB → 2.4 MB)
  Reputation-Matrix2/data/stores/characters/shadeward-a.json   + 3 eventStates entries (remi, markop, bowser — bowser gains the array)
  Reputation-Matrix2/data/stores/characters/shadeward-b.json   + 1 eventStates entry (archie)
  Reputation-Matrix2/data/stores/characters/material-b.json    + 1 eventStates entry (eager)
  Reputation-Matrix2/data/stores/characters/feyward.json       + 1 eventStates array (hjumpik)
  docs/IMAGE_GUIDELINES.md       registry reference lists gain the five new state files;
                                 §3.4 trap list gains the mislabeled UpdatedMostuptodateplayer/markop.png warning

GENERATED (do not hand-edit)
  Reputation-Matrix2/data/characters.json        rebuilt by tools/build-json-stores.py --build
  Reputation-Matrix2/data/events.json            rebuilt by tools/build-json-stores.py --build
  (all six store bundles rebuilt; --check clean)
```

Every new plate is referenced by an `eventStates` entry on its character
record — the lead rotator's state frames (`leadFrames()`), the same surface
the Groove six already rotate on. The renamed
`dan-blackout-blind.png` (dropped the `-splint` suffix when the render
showed the groping beat but not the bandage) is wired under that name.

## Verification of the renders

`generate_image` returns success per file, not a look. Multi-image
`read_file` batches proved unreliable this session (images came back
associated with the wrong paths), so every plate was checked the same way:
a Pillow contact sheet of all ten files — the eight new plates plus two
known-content anchors (`portraits/player/remi.png`, the map-girl, and
`portraits/dan_grove_splinted.png`) — read as a single image, then four
zoom crops for the small must-appear details. Anchors rendered correctly,
so the sheet is trustworthy.

Checked against the must-appear lists, plate by plate:

| Plate | Verdict |
|---|---|
| archie-breakfast | ✓ hooded armour, spellbook of crossings-out, poison-check gesture, stall lantern, soot. **Miss:** third eye hidden by the hood (documented, not regenerated — composition is right and the canon lead plate also shadows the brow) |
| remi-staff | ✓ chin-length red hair, sunflower, **teal** skirt, chain shirt, bedrolls, glowing-staff, chocolate wrapper, parchment backdrop |
| markop-rivers | ✓ horse-headed centaur (not human-headed), dapple grey, blonde mane, scratches, hogtied white-cap Toad on his back, rope coil. Deviation: street backdrop instead of plain — it serves the "engine-room run" beat; kept |
| eager-spy | ✓ white cap/red spots, bandage on cap, olive tunic, satchel, creeping stride, cream backdrop, no dizzy stars |
| dan-blackout-blind | ✓ red cap/white spots, chainmail, scowl, arms out, eyes shut mid-bump. **Miss:** splinted thumb not visible — hence the file rename; the splint stays claimed on the existing Grove Floor entry |
| bowser-raid | ✓ spiked shell, mane, fangs, iron maul, soot/scorch, gold-lit rubble, grimdark family |
| hjumpik-sixth | ✓ beast-pelt hood, green-swirl bracers, axe, **glowing soul ring, key ring and brass cowbell at the belt** (zoom-verified), torchlit ivy corridor |
| archie-grove-fix | ✓ drained, hand to chest, crossed-out spellbook, **one blazing shrub**, faint spider eyes in the smoke (zoom-verified) — the Remi/map content is gone |

## Tests

- `python3 tools/build-json-stores.py --build --check` — exit 0.
- Art contracts (the `test-appearance-chronology.mjs` block, run inline
  because the test file itself crashes at baseline): every local character
  art reference resolves ✓; grove-six `eventStates` coverage ✓; every
  `eventStates.event` id resolves in `events.json` ✓; all seven new plates
  wired to the intended records ✓.
- `python3 tools/check-event-art.py` — exit 0.
- `python3 tools/check-external-art.py` — exit 0.
- `python3 tools/check-local-paths.py` — exit 1, **pre-existing**: identical
  failure on stashed baseline (four `workflow/` and `/panel/api/vram`
  paths, none touched here).
- `node tools/tests/test-appearance-chronology.mjs` — crashes at baseline
  too (`deadlineMovers is not defined` inside its own `index.html` eval at
  line 267); reproduced on a stashed tree, so not introduced by this pass.

## Run report

`docs/run-reports/2026-12-10-party-current-states.md` — this file.

## Follow-up: transparent full-body game-sync sprites

Per follow-up request, all seven main-cast full-body sprites linked by `characters.json` (`fullBody`) and the Foundry game sync were updated with matching current-event transparent-background PNGs (1024×1024 RGBA, generated on flat `#DCDCDC` and cut with `tools/cutout-fullbody.py`, verified on a dark-checker contact sheet with two anchors):

- `Reputation-Matrix2/portraits/player/fullbody/archie_miser.png`
- `Reputation-Matrix2/portraits/player/fullbody/remi_akamatsu_full_backstory.png`
- `Reputation-Matrix2/portraits/player/fullbody/markop.png`
- `Reputation-Matrix2/portraits/player/fullbody/bowser.png` (also synced to `portraits/fullbody/bowser.png`)
- `Reputation-Matrix2/portraits/player/fullbody/eager.png`
- `Reputation-Matrix2/portraits/player/fullbody/dan_the_toad.png` (also synced to `portraits/fullbody/dan.png`)
- `Reputation-Matrix2/portraits/player/fullbody/hjumpik.png`
