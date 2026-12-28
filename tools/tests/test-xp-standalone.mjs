// Standalone XP alias-navigation checks. These execute the actual inline
// helper block without requiring a browser or a third-party test dependency.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const repoRoot = new URL('../../', import.meta.url);
const standalone = readFileSync(new URL('Reputation-Matrix2/app/pages/standalone/xp.html', repoRoot), 'utf8');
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

console.log(`ALL STANDALONE XP TESTS PASS (${passed} checks)`);
