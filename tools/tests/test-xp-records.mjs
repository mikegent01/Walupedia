// Focused tests for the shared XP source/dossier resolver.
// Run with: node tools/tests/test-xp-records.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const repoRoot = new URL('../../', import.meta.url);
const context = { console };
context.globalThis = context;
vm.createContext(context);
vm.runInContext(readFileSync(new URL('Reputation-Matrix2/app/core/xp-records.js', repoRoot), 'utf8'), context);
const XP = context.WalupediaXP;
assert.ok(XP, 'classic-script module exposes WalupediaXP');

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('OK  ', name);
}

const award = (xpKey, cat, xp, title = 'Event — Example') => ({
  xpKey, articleId: xpKey, name: xpKey, cat, xp, title
});

check('collects registry, event, battle, and major-battle rows', () => {
  const registryAward = award('waluigi', 'survival', 320);
  const rows = XP.collectAwardRows({
    registry: { e1: [registryAward] },
    events: [{ id: 'e2', xpAwards: [award('archie', 'magic', 380)] }],
    battles: [{ id: 'b1', xpAwards: [award('markop', 'combat', 300)] }],
    majorBattles: [{ id: 'm1', xpAwards: [award('remi', 'discovery', 260)] }]
  });
  assert.equal(JSON.stringify(rows.map(row => row.recordKind)), JSON.stringify(['events', 'events', 'battles', 'majorBattles']));
  assert.equal(rows.filter(row => row.pending).length, 3);
  assert.equal(rows[0].pending, false);
});

check('filing order is preserved and registry-only rows stay explicitly unordered', () => {
  const rows = XP.collectAwardRows({
    registry: { registry_only: [award('waluigi', 'survival', 320)] },
    events: [{ id: 'event', xpAwards: [award('archie', 'magic', 380)] }],
    battles: [{ id: 'battle', xpAwards: [award('markop', 'combat', 300)] }]
  });
  assert.equal(rows.find(row => row.eventId === 'registry_only').recordOrder, -1);
  assert.equal(rows.find(row => row.eventId === 'event').recordOrder, 0);
  assert.equal(rows.find(row => row.eventId === 'battle').recordOrder, 0);
});

check('deduplicates registry/record mirrors but not same-source duplicate lines', () => {
  const original = award('bones', 'survival', 400, 'Event — Alpine');
  const mirror = { ...original, title: 'Flight from the Alpine Inn' };
  const rows = XP.collectAwardRows({
    registry: { e1: [original] },
    events: [{ id: 'e1', xpAwards: [mirror, mirror] }]
  });
  assert.equal(rows.length, 2, 'one confirmed mirror and one retained same-source line');
  assert.equal(rows[0].sources.includes('registry'), true);
  assert.equal(rows[0].sources.includes('record'), true);
  assert.equal(rows[0].pending, false);
  assert.equal(rows[1].pending, true);
});

check('normalizes legacy character/amount/type awards without discarding them', () => {
  const rows = XP.collectAwardRows({
    events: [{ id: 'legacy', xpAwards: [{ character: 'village_elder', amount: 100, type: 'Social XP', reason: 'Parley' }] }]
  });
  assert.equal(rows.length, 1);
  assert.equal(XP.amountOf(rows[0]), 100);
  assert.equal(XP.categoryOf(rows[0]), 'social');
  assert.equal(rows[0].reason, 'Parley');
  assert.equal(XP.formatSigned(100), '+100');
  assert.equal(XP.formatSigned(-150), '-150');
});

check('event fallback includes linked battle records without affecting aggregate rows', () => {
  const input = {
    events: [{ id: 'event', relatedArticles: [] }],
    battles: [{ id: 'battle', relatedArticles: ['event'], xpAwards: [award('archie', 'combat', 220)] }]
  };
  assert.equal(XP.collectAwardRows(input).length, 1);
  const linked = XP.awardsForEvent(input, 'event');
  assert.equal(linked.length, 1);
  assert.equal(linked[0].recordId, 'battle');
  assert.equal(linked[0].eventId, 'event');
});

const players = {
  dan: { name: 'Dan', currentXP: 3910, entries: [{ title: 'Event — The Grove of Woe Incident', cat: 'magic', xp: 360 }] },
  originaldan: { name: 'Original Dan', currentXP: 25690, entries: [{ title: 'Event — The Grove of Woe Incident', cat: 'combat', xp: 380 }] },
  feywarddan: { name: 'Feyward Dan', currentXP: 1960, entries: [] },
  dan_the_toad: { name: 'Dan (The Parallel Paradox)', currentXP: 0, entries: [] },
  toad_lee: { name: 'Toad Lee', currentXP: 0, entries: [] },
  toadlee: { name: 'Toad Lee', currentXP: 5790, entries: [] }
};
const summary = {
  dan: { xpKey: 'originaldan', name: 'Original Dan' },
  dan_the_toad: { xpKey: 'feywarddan', name: 'Feyward Dan' },
  toad_lee: { xpKey: 'toadlee', name: 'Toad Lee' }
};
const danRows = [
  { xpKey: 'dan', articleId: 'dan', name: 'Dan', cat: 'magic', xp: 360, title: 'Event — The Grove of Woe Incident' },
  { xpKey: 'originaldan', articleId: 'dan', name: 'Original Dan', cat: 'combat', xp: 380, title: 'Event — The Grove of Woe Incident' },
  { xpKey: 'feywarddan', articleId: 'dan_the_toad', name: 'Feyward Dan', cat: 'discovery', xp: 140, title: 'Event — The Grove of Woe Incident' }
];

check('xpKey wins over a shared articleId for all three Dan identities', () => {
  assert.equal(XP.resolveAwardPlayer(danRows[0], players, { summary }).key, 'dan');
  assert.equal(XP.resolveAwardPlayer(danRows[1], players, { summary }).key, 'originaldan');
  assert.equal(XP.resolveAwardPlayer(danRows[2], players, { summary }).key, 'feywarddan');
});

check('canonical xpKey aliases do not select empty duplicate roster rows', () => {
  const row = { xpKey: 'toadlee', articleId: 'toad_lee', name: 'Toad Lee', cat: 'social', xp: 220 };
  assert.equal(XP.resolveAwardPlayer(row, players, { summary }).key, 'toadlee');
});

check('conflicting identities are reported instead of guessed', () => {
  const row = { xpKey: 'unknown_dan_variant', articleId: 'dan', name: 'Dan', cat: 'magic', xp: 10 };
  const resolved = XP.resolveAwardPlayer(row, players, { summary });
  assert.equal(resolved.key, null);
  assert.equal(resolved.ambiguous, true);
  assert.ok(resolved.candidates.includes('dan'));
  assert.ok(resolved.candidates.includes('originaldan'));
});

check('dossier views separate confirmed entries, registry review, and previews', () => {
  const rows = [
    { ...danRows[0], source: 'registry', sources: ['registry'], pending: false, eventId: 'grove', recordId: 'grove', recordKind: 'events' },
    { ...danRows[1], title: 'Event — Preview', source: 'record', sources: ['record'], pending: true, eventId: 'preview', recordId: 'preview', recordKind: 'events' },
    { ...danRows[2], source: 'registry', sources: ['registry'], pending: false, eventId: 'grove', recordId: 'grove', recordKind: 'events' }
  ];
  const before = JSON.stringify(players);
  const result = XP.buildDossierViews(players, rows, { summary });
  assert.equal(result.views.dan.confirmed.length, 1);
  assert.equal(JSON.stringify(result.views.dan.matchedEntryIndexes), JSON.stringify([0]));
  assert.equal(result.views.originaldan.pending.length, 1);
  assert.equal(result.views.originaldan.pendingXP, 380);
  assert.equal(result.views.feywarddan.review.length, 1);
  assert.equal(JSON.stringify(players), before, 'reconciliation never mutates ledger data');
});

check('empty archive aliases resolve to populated dossiers without merging Dan', () => {
  const aliasRow = { xpKey: 'toad_lee', articleId: 'toad_lee', name: 'Toad Lee', cat: 'social', xp: 220 };
  assert.equal(XP.resolveAwardPlayer(aliasRow, players, { summary }).key, 'toadlee');
  const danAlias = { xpKey: 'dan_the_toad', articleId: 'dan_the_toad', name: 'Feyward Dan', cat: 'combat', xp: 280 };
  assert.equal(XP.resolveAwardPlayer(danAlias, players, { summary }).key, 'feywarddan');
  assert.equal(XP.resolveAwardPlayer(danRows[0], players, { summary }).key, 'dan');
});

check('duplicate display names are review candidates, not a guessed alias', () => {
  const resolved = XP.resolveAwardPlayer({ name: 'Toad Lee', cat: 'social', xp: 10 }, players, { summary });
  assert.equal(resolved.key, null);
  assert.equal(resolved.ambiguous, true);
  assert.ok(resolved.candidates.includes('toad_lee'));
  assert.ok(resolved.candidates.includes('toadlee'));
});

check('one ledger entry cannot be confirmed by duplicate source rows', () => {
  const row = { ...danRows[0], source: 'registry', sources: ['registry'], pending: false, eventId: 'grove', recordId: 'grove', recordKind: 'events' };
  const result = XP.buildDossierViews(players, [row, row], { summary });
  assert.equal(result.views.dan.confirmed.length, 1);
  assert.equal(result.views.dan.review.length, 1);
  assert.equal(JSON.stringify(result.views.dan.matchedEntryIndexes), JSON.stringify([0]));
});

check('direct routes distinguish session records from major battles', () => {
  assert.equal(XP.recordRoute('the_grove_of_woe_incident', 'events'), '#/article/the_grove_of_woe_incident');
  assert.equal(XP.recordRoute('the_lounge_brawl', 'battles'), '#/article/the_lounge_brawl');
  assert.equal(XP.recordRoute('wyrm_awakening_breach', 'majorBattles'), '#/mbattle/wyrm_awakening_breach');
  assert.equal(XP.archiveHref('the_lounge_brawl', 'battles'), '../../../../index.html#/article/the_lounge_brawl');
  assert.equal(XP.directArchiveHref('../battlefield/battlefield.html#/article/the_grove_of_woe_incident'), '../../../../index.html#/article/the_grove_of_woe_incident');
});

check('inline JSON extraction respects nested objects and braces in strings', () => {
  const html = 'const XP_EVENT_AWARDS = {"e":{"x":"} [ still text ]","nested":[1,{"y":2}]}};';
  assert.equal(JSON.stringify(XP.extractInlineObject(html, 'XP_EVENT_AWARDS')), JSON.stringify({ e: { x: '} [ still text ]', nested: [1, { y: 2 }] } }));
  assert.equal(XP.extractInlineObject(html, 'missing'), null);
});

// Smoke-test the real source shapes and the known Dan collision. These are
// assertions about source data, not a request to reconcile or rewrite totals.
const index = readFileSync(new URL('index.html', repoRoot), 'utf8');
const registry = XP.extractInlineObject(index, 'XP_EVENT_AWARDS');
const actualPlayers = XP.extractInlineObject(readFileSync(new URL('Reputation-Matrix2/app/pages/standalone/xp.html', repoRoot), 'utf8'), 'PLAYERS');
const events = JSON.parse(readFileSync(new URL('Reputation-Matrix2/data/events.json', repoRoot), 'utf8'));
const battles = JSON.parse(readFileSync(new URL('Reputation-Matrix2/data/battles.json', repoRoot), 'utf8'));
const majorBattles = JSON.parse(readFileSync(new URL('Reputation-Matrix2/data/majorBattles.json', repoRoot), 'utf8'));
check('real registry and manifests produce source rows including battles', () => {
  const rows = XP.collectAwardRows({ registry, events, battles, majorBattles });
  assert.ok(rows.length > 600);
  assert.ok(rows.some(row => row.recordKind === 'battles' && row.recordId === 'the_scorncrow_skirmish_battle'));
  assert.ok(rows.some(row => row.recordKind === 'majorBattles') === false, 'majorBattles currently has no xpAwards');
});
check('real Grove of Woe awards resolve to distinct standalone dossiers', () => {
  const rows = XP.collectAwardRows({ registry, events, battles, majorBattles }).filter(row => row.eventId === 'the_grove_of_woe_incident');
  const dan = rows.find(row => row.xpKey === 'dan');
  const original = rows.find(row => row.xpKey === 'originaldan');
  const feyward = rows.find(row => row.xpKey === 'feywarddan');
  assert.equal(XP.resolveAwardPlayer(dan, actualPlayers, { summary: XP.extractInlineObject(index, 'XP_SUMMARY') }).key, 'dan');
  assert.equal(XP.resolveAwardPlayer(original, actualPlayers, { summary: XP.extractInlineObject(index, 'XP_SUMMARY') }).key, 'originaldan');
  assert.equal(XP.resolveAwardPlayer(feyward, actualPlayers, { summary: XP.extractInlineObject(index, 'XP_SUMMARY') }).key, 'feywarddan');
});

console.log(`ALL XP RECORD TESTS PASS (${passed} checks)`);
