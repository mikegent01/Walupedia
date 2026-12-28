// Standalone XP alias-navigation checks. These execute the actual inline
// helper block without requiring a browser or a third-party test dependency.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const repoRoot = new URL('../../', import.meta.url);
const standalone = readFileSync(new URL('Reputation-Matrix2/app/pages/standalone/xp.html', repoRoot), 'utf8').replace(/\r\n/g, '\n');
const index = readFileSync(new URL('index.html', repoRoot), 'utf8');
const context = { console };
context.globalThis = context;
vm.createContext(context);
vm.runInContext(readFileSync(new URL('Reputation-Matrix2/app/core/xp-records.js', repoRoot), 'utf8'), context);
const XP = context.WalupediaXP;
const players = XP.extractInlineObject(standalone, 'PLAYERS');
const summary = XP.extractInlineObject(index, 'XP_SUMMARY');
assert.ok(players && summary, 'real standalone roster and archive summary are readable');
context.PLAYERS = players;
context.XP_LEDGER_SOURCE = { summary };

const aliasStart = standalone.indexOf('function xpLedgerAliases(');
const aliasEnd = standalone.indexOf('\n\nasync function loadXpLedgerSources', aliasStart);
const panelStart = standalone.indexOf('function xpLedgerPanelKey(');
const panelEnd = standalone.indexOf('\n\nfunction activatePanel(', panelStart);
assert.ok(aliasStart >= 0 && aliasEnd > aliasStart && panelStart >= 0 && panelEnd > panelStart, 'standalone alias helpers found');
vm.runInContext(standalone.slice(aliasStart, aliasEnd) + '\n' + standalone.slice(panelStart, panelEnd), context);

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('OK  ', name);
}

check('explicit empty article-key aliases open populated dossiers', () => {
  const expected = {
    dan_the_toad: 'feywarddan',
    toad_lee: 'toadlee',
    green_t: 'greent',
    remi_akamatsu_full_backstory: 'remi',
    mystic_morel: 'mysticmorel'
  };
  for (const [alias, target] of Object.entries(expected)) {
    assert.equal(context.xpLedgerPanelKey(alias), target, alias);
  }
});

check('populated Dan identities are never captured by an archive alias', () => {
  for (const key of ['dan', 'originaldan', 'feywarddan']) {
    assert.equal(context.xpLedgerPanelKey(key), key, key);
  }
});

check('an unavailable archive summary leaves aliases unmerged', () => {
  context.XP_LEDGER_SOURCE = { summary: {} };
  assert.equal(context.xpLedgerPanelKey('toad_lee'), 'toad_lee');
  assert.equal(context.xpLedgerPanelKey('dan_the_toad'), 'dan_the_toad');
});

// The latest-event feed uses the same real source shapes as the page. Keep
// this check independent of JSDOM so filing-order regressions are caught in CI.
const latestStart = standalone.indexOf('function latestXpEmbeddedEntries(');
const latestEnd = standalone.indexOf('\nfunction latestXpPanel()', latestStart);
const hrefStart = standalone.indexOf('function xpEntryHref(');
const hrefEnd = standalone.indexOf('\nfunction xpEntryTitleLink', hrefStart);
assert.ok(latestStart >= 0 && latestEnd > latestStart && hrefStart >= 0 && hrefEnd > hrefStart, 'latest XP and source-link helpers found');
vm.runInContext(standalone.slice(latestStart, latestEnd) + '\n' + standalone.slice(hrefStart, hrefEnd), context);
const sortStart = standalone.indexOf('function syncEntrySort(');
const sortEnd = standalone.indexOf('\nfunction renderEntries(', sortStart);
assert.ok(sortStart >= 0 && sortEnd > sortStart, 'dossier entry sort helpers found');
vm.runInContext(standalone.slice(sortStart, sortEnd), context);
context.window = context;
context.WalupediaXP = XP;
context.XP_SOURCE_LINKS = {};
context.PLAYERS = players;

const targetId = 'the_student_encampment_the_flaming_tree_and_the_underground_precinct';
const events = JSON.parse(readFileSync(new URL('Reputation-Matrix2/data/events.json', repoRoot), 'utf8'));
const targetRows = XP.collectAwardRows({ registry: {}, events, battles: [], majorBattles: [] })
  .filter(row => row.eventId === targetId);
assert.equal(targetRows.length, 4);
assert.ok(targetRows.every(row => row.recordOrder === 155), 'the shared collector preserves filing order');
const aliases = {};
Object.entries(summary).forEach(([key, record]) => {
  if (record && record.xpKey && record.xpKey !== key) aliases[key] = record.xpKey;
});
const targetViews = XP.buildDossierViews(players, targetRows, { summary, aliases }).views;

check('every event article preserves its record awards, including the other recent filings', () => {
  const allRows = XP.collectAwardRows({ registry: {}, events, battles: [], majorBattles: [] });
  const expected = events.reduce((total, event) => total + (event.xpAwards?.length || 0), 0);
  assert.equal(allRows.length, expected);
  for (const event of events) {
    const actual = allRows.filter(row => row.eventId === event.id).length;
    assert.equal(actual, event.xpAwards?.length || 0, event.id);
  }
  const recent = events.slice(-5).map(event => (event.xpAwards?.length || 0));
  assert.equal(JSON.stringify(recent), JSON.stringify([0, 0, 0, 4, 4]));
});

check('latest XP includes the newest filed event awards without mutating dossiers', () => {
  context.XP_LEDGER_SOURCE = { status: 'ready', views: targetViews };
  const before = JSON.stringify(players);
  const rows = context.latestXpEntries(12);
  assert.equal(JSON.stringify(rows.slice(0, 4).map(row => row.entry.xp)), JSON.stringify([360, 280, 240, 180]));
  assert.ok(rows.slice(0, 4).every(row => row.entry.recordId === targetId && row.sourceStatus === 'confirmed'));
  assert.ok(rows.slice(0, 4).every(row => row.entry.date === '5 Aethel, 1040 BF'));
  assert.equal(JSON.stringify(players), before, 'source previews do not change authoritative dossiers');
});

check('latest XP source cards link directly to their filed event', () => {
  context.XP_LEDGER_SOURCE = { status: 'ready', views: targetViews };
  const row = context.latestXpEntries(1)[0];
  assert.equal(context.xpEntryHref(row.entry), `../../../../index.html#/article/${targetId}`);
});

check('confirmed source mirrors replace embedded cards instead of duplicating them', () => {
  const key = 'hjumpik';
  const embedded = players[key].entries.find(entry => entry.title.includes('Toad Lee’s Missing Time') && Number(entry.xp) === 360);
  assert.ok(embedded, 'real confirmed mirror fixture found');
  const row = {
    ...embedded,
    xpKey: key,
    articleId: key,
    name: 'Hjumpik',
    eventId: 'feyward_amnesia_vines_morel_steely',
    recordId: 'feyward_amnesia_vines_morel_steely',
    recordKind: 'events',
    recordOrder: 154,
    source: 'registry',
    sources: ['registry'],
    pending: false
  };
  const view = XP.buildDossierViews({ [key]: players[key] }, [row], { summary: {} }).views;
  context.XP_LEDGER_SOURCE = { status: 'ready', views: view };
  const matches = context.latestXpEntries(12).filter(item => item.key === key && item.entry.title === embedded.title && Number(item.entry.xp) === 360);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].sourceStatus, 'confirmed');
});

check('unavailable sources retain the embedded latest-XP fallback', () => {
  context.XP_LEDGER_SOURCE = { status: 'unavailable', views: {} };
  const rows = context.latestXpEntries(1);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].sourceStatus, 'ledger');
  assert.equal(rows[0].entry.recordId, targetId, "posted awards are in the embedded ledger");
});

check('dossier XP sort shows the greatest XP gained first and synchronizes the menu', () => {
  const top = context.sortXpEntries(players.archie.entries, 'xp').slice(0, 4).map(entry => entry.xp);
  assert.equal(JSON.stringify(top), JSON.stringify([1200, 900, 850, 800]));
  const dated = [
    { title: 'older smaller gain', xp: 100, dateSort: 999 },
    { title: 'newer larger gain', xp: 1200, dateSort: 1 }
  ];
  assert.equal(context.sortXpEntries(dated, 'xp')[0].title, 'newer larger gain');
  const select = { value: 'newest' };
  context.document = { getElementById: id => id === 'archie-entry-sort' ? select : null };
  context.syncEntrySort('archie', 'xp');
  assert.equal(select.value, 'xp');
  delete context.document;
});

check('dossier timeline and newest sorts retain their date ordering', () => {
  const fixture = [
    { title: 'old high', xp: 1200, dateSort: 100, cat: 'combat' },
    { title: 'new low', xp: 100, dateSort: 200, cat: 'stealth' },
    { title: 'new high', xp: 900, dateSort: 200, cat: 'combat' }
  ];
  assert.equal(JSON.stringify(context.sortXpEntries(fixture, 'newest').map(entry => entry.title)), JSON.stringify(['new high', 'new low', 'old high']));
  assert.equal(JSON.stringify(context.sortXpEntries(fixture, 'date').map(entry => entry.title)), JSON.stringify(['old high', 'new high', 'new low']));
});

check('dossier newest sort leads with the latest filing and sinks the undated Prior Ledger', () => {
  const newest = context.sortXpEntries(players.archie.entries, 'newest');
  assert.equal(newest[0].recordId, targetId);
  assert.ok(Number(newest[newest.length - 1].dateSort) >= 90000000);
});

check('an award filed on an event and its battle is posted once', () => {
  const imp = players.markop.entries.filter(entry => entry.recordId === 'the_imp_ambush_aftermath_and_kyrn_cell_escape');
  assert.equal(imp.length, 1);
  assert.equal(JSON.stringify(imp[0].mirrorIds), JSON.stringify(['battle_second_imp_offensive_kyrn_facility_breakout']));
});

check('the archive summary and the dossier page agree on every total', () => {
  for (const row of Object.values(summary)) {
    const player = players[row.xpKey];
    if (player) assert.equal(row.currentXP, player.currentXP, row.xpKey);
  }
});

console.log(`ALL STANDALONE XP TESTS PASS (${passed} checks)`);
