# Run report — The Ghost Train and the Toads Who Fight as One

**Run date:** 2026-10-23
**Branch:** `arena/e8aeccd1-walupedia`
**Filing:** `the_ghost_train_and_the_toads_who_fight_as_one`
**Purpose:** Continue the 1 Aethel Purple Town account from the party’s reunion at Blackbloom Rampart through the wreck exploration and unfinished Toad confrontation.

## Files created or edited

### Created

- `Reputation-Matrix2/assets/images/events/purple-town-ghost-train/ghost-carriage-remi.jpg` — interior scene plate; Remi and Mossy are drawn from archive portraits.
- `Reputation-Matrix2/assets/images/events/purple-town-ghost-train/rivers-at-the-wreck.jpg` — Green T, Speaker Rivers, and Markop use archive portraits; unnamed Toads remain indistinct.
- `Reputation-Matrix2/assets/images/events/purple-town-ghost-train/archie-disguise-fireball.jpg` — Archie’s specified Disguise Self form and Markop use archive portraits; the fireball is shown before impact.
- `Reputation-Matrix2/data/stores/commentaries/the_ghost_train_and_the_toads_who_fight_as_one_commentary.json` — seven-section Waluigi’s Cut.
- `docs/run-reports/2026-10-23-purple-town-ghost-train.md` — this report.

### Edited

- `Reputation-Matrix2/data/stores/events/material/1040-aethel-c.json` — expanded the event from 1,003 to 1,751 description words; added three inline field plates and more source dialogue. Prior event records were retained.
- `Reputation-Matrix2/data/stores/manifest.json` — registered the event in the material 1040 shard and its commentary.
- `Reputation-Matrix2/data/mainPage.json` — refreshed the generated campaign-front strip; the existing lead image remains the Mario front.
- `index.html` — prepended a Recent Adventures feed card and updated the filing-room plate count to include inline Markdown images.
- `Reputation-Matrix2/data/wahwire/posts.json` — added one linked Waluigi post (order 223).
- `tools/rnn-scripts/pending-news-articles.json` — added the filing at the top of the queue, ahead of later-dated entries.
- `Reputation-Matrix2/data/events.json`, `Reputation-Matrix2/data/commentaries.json`, and the other generated JSON bundles — rebuilt from source shards; total event records remain 150.

## Article and commentary

- **Date:** 1 Aethel, 1040 BF, as a same-day continuation of the supplied Purple Town record. No hour, travel interval, or distance was inferred. Time code: `TC:1040-09-01/MAT`.
- **Place:** recorded as an unnamed trackside wreck reached by following Mossy toward smoke. The source mostly calls it a train but once says “crashed plane”; the article preserves that inconsistency rather than choosing a geography or vehicle beyond the repeated train details.
- **Identity:** Bluey resolves to the existing `toad_bluey` roster entry. “Riche Iser” and “Whitesmith” remain attributed as transcribed names with roster matches unverified. Archie’s Disguise Self description is recorded; the exchange involving “Bones” and “Skylaa” does not establish the disguised figure’s identity or resolve the name relationship.
- **Objects and rewards:** the Toads say they have a “ghost core,” but its nature is not described. Remi finds 30 gold and an emergency button; the record does not say she uses or keeps either, so no inventory or wallet balance was changed.
- **Outcome:** no XP or reputation change was supplied. The confrontation is unfinished at the Toads’ chant and their push against Markop. No victor, custody outcome, or medical outcome was added.
- **Commentary:** seven chronological sections, 1,987 words; 0.88× source length; Waluigi presence 25.2/1,000 words; emphasis capitals 23.7/1,000; three WAHs. The in-world projector conceit stays in “during” stance, and the quoted lines match the source record.

## Art references and plates

The existing lead plate, `ghost-conductor.jpg`, remains character-free. The three new plates use only character portraits from `Reputation-Matrix2/portraits/` as references:

- Remi (`remi_akamatsu_full_backstory.jpg`) and Mossy (`mossy.png`) for the conductor-carriage scene.
- Green T (`green_t.png`), Speaker Rivers (`liberated-toads/roster/toad_20_speaker_rivers.png`), and Markop (`player/markop.png`) for the salvage confrontation.
- Archie (`archie_miser_v2.png`) and Markop (`player/markop.png`) for the disguised fireball beat; Archie is rendered in the described form without his true third eye.

All four JPEGs are below 300 KB and were reviewed after generation. The two unknown Toads in the confrontation art remain silhouettes rather than being assigned roster appearances.

## RNN

The new filing was added to the pending queue with the actual filing date, 2026-10-23. The queue now has **six** pending items; the threshold is ten, so EP 007 was not created and EP 006 remains unchanged. Five later-dated queue entries were retained.

## Verification

- `python3 tools/build-json-stores.py --build --check` — **PASS**; shards and generated bundles match.
- `python3 tools/check-commentaries.py` — this commentary passes its structural, voice, length, and dialogue-fidelity checks. The repository-wide run still reports unrelated legacy warnings.
- `python3 tools/check-timecodes.py --strict` — **PASS**.
- `python3 tools/check-home-feed.py` — **PASS**; the filing is the latest update and the last appended feed item.
- `python3 tools/build-campaign-fronts.py --check` — **PASS**; six current campaign fronts.
- `python3 tools/build-rnn-broadcast.py --check` — **PASS**; EP 006 still builds at 5:06, with no files written.
- `python3 tools/check-event-art.py --check` — **PASS**; the lead image path resolves. One other existing filing remains without lead art.
- `python3 tools/check-readability.py --event the_ghost_train_and_the_toads_who_fight_as_one` — no readability flags.
- `node tools/tests/test-events-battles-pages.mjs` — **PASS**.
- `git diff --check` — **PASS**.

The focused event, commentary, image, feed, and queue changes were isolated for publication on `arena/e8aeccd1-walupedia`; unrelated pre-existing workspace changes were intentionally excluded.

## Open questions preserved

The train/plane wording, the wreck’s location and cause, the ghost core’s nature, Remi’s later possession of the finds, the disguised figure’s identity, Rivers’ condition and custody, and the outcome of the fight remain unresolved by the supplied account.
