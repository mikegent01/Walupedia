// Root Router XP integration checks. These execute the actual helper block
// from index.html with the real source bundles, without booting the whole app.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const repoRoot = new URL('../../', import.meta.url);
const html = readFileSync(new URL('index.html', repoRoot), 'utf8');
const readJson = path => JSON.parse(readFileSync(new URL(path, repoRoot), 'utf8'));
const context = { console };
context.globalThis = context;
vm.createContext(context);
vm.runInContext(readFileSync(new URL('Reputation-Matrix2/app/core/xp-records.js', repoRoot), 'utf8'), context);
const XP = context.WalupediaXP;
const registry = XP.extractInlineObject(html, 'XP_EVENT_AWARDS');
const summary = XP.extractInlineObject(html, 'XP_SUMMARY');
assert.ok(registry && summary, 'root inline XP objects are readable');

Object.assign(context, {
  XP_EVENT_AWARDS: registry,
  XP_SUMMARY: summary,
  DATA: {
    events: readJson('Reputation-Matrix2/data/events.json'),
    battles: readJson('Reputation-Matrix2/data/battles.json'),
    majorBattles: readJson('Reputation-Matrix2/data/majorBattles.json')
  },
  INDEX: {},
  Router: { go() {} },
  openId() {},
  esc: value => String(value == null ? '' : value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character])),
  prettyId: value => String(value || '').replace(/_/g, ' '),
  parseYear: value => {
    const match = String(value || '').match(/(\d{3,4})\s*BF/i) || String(value || '').match(/\b(\d{3,4})\b/);
    return match ? Number(match[1]) : null;
  },
  XP_CAT_COLORS: {},
  XP_THRESH: [0, 0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000]
});
context.window = context;

const helperStart = html.indexOf('function xpLevelOf(');
const helperEnd = html.indexOf('// Surface congress votes', helperStart);
const aggregateStart = html.indexOf('function _xpAggregate()');
const aggregateEnd = html.indexOf('function view_xpLeaderboard()', aggregateStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart && aggregateStart >= 0 && aggregateEnd > aggregateStart, 'root XP helper blocks found');
vm.runInContext(html.slice(helperStart, helperEnd) + '\n' + html.slice(aggregateStart, aggregateEnd), context);

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('OK  ', name);
}

check('root lookup does not capture Dan through the archive alias', () => {
  assert.equal(context.xpLookup({ xpKey: 'dan', articleId: 'dan', name: 'Dan' }), null);
  assert.equal(context.xpPersonKey({ xpKey: 'dan', articleId: 'dan', name: 'Dan' }), 'dan');
  assert.equal(context.xpLookup({ xpKey: 'originaldan', articleId: 'dan', name: 'Original Dan' }), context.XP_SUMMARY.dan);
  assert.equal(context.xpPersonKey({ xpKey: 'originaldan', articleId: 'dan', name: 'Original Dan' }), 'originaldan');
  assert.equal(context.xpLookup({ xpKey: 'feywarddan', articleId: 'dan_the_toad', name: 'Feyward Dan' }), context.XP_SUMMARY.dan_the_toad);
  assert.equal(context.xpPersonKey({ xpKey: 'feywarddan', articleId: 'dan_the_toad', name: 'Feyward Dan' }), 'feywarddan');
});

check('root event lookup includes canonical battle award records', () => {
  const rows = context.xpAwardsForEvent('the_scorncrow_skirmish_battle');
  assert.ok(rows.length >= 14);
  assert.ok(rows.some(row => row.recordKind === 'battles' && row.xpKey === 'originaldan' && row.xp === 150));
  assert.ok(rows.every(row => row.recordKind !== 'majorBattles'));
});

check('root aggregate keeps colliding record kinds in separate buckets', () => {
  const aggregate = context._xpAggregate();
  assert.equal(aggregate.totalRows, 682);
  assert.ok(aggregate.byEvent['battles:the_scorncrow_skirmish_battle']);
  assert.ok(!aggregate.byEvent.the_scorncrow_skirmish_battle);
  const before = aggregate.totalRows;
  context.DATA.majorBattles = [{ id: 'major_test', title: 'Major test', xpAwards: [{ xpKey: 'archie', articleId: 'archie', name: 'Archie', cat: 'combat', xp: 125, title: 'Major test' }] }];
  context.invalidateXpAggregate();
  const withMajor = context._xpAggregate();
  assert.equal(withMajor.totalRows, before + 1);
  assert.equal(withMajor.byEvent['majorBattles:major_test'].total, 125);
});

check('root award cards render legacy amount/type fields without NaN', () => {
  const row = { character: 'village_elder', amount: 100, type: 'Social XP', reason: 'Parley', title: 'Legacy event', eventId: 'legacy', recordId: 'legacy', recordKind: 'events', source: 'record', pending: true };
  const group = { eventId: 'legacy', articleId: 'village_elder', xpKey: '', name: 'Village Elder', total: 100, lines: [row] };
  const output = context.xpAwardRowHtml(group, { eventId: 'legacy', partyTotal: 100, rank: 1 });
  assert.ok(output.includes('+100'));
  assert.ok(!output.includes('NaN'));
  assert.ok(output.includes('Preview'));
  assert.ok(output.includes('Social'));
});

check('root award cards keep negative XP adjustments signed and valid', () => {
  const row = { character: 'militia_sweep_officer', amount: -150, type: 'Reputation Penalty', title: 'Legacy penalty', eventId: 'legacy_penalty', recordId: 'legacy_penalty', recordKind: 'battles', source: 'record', pending: true };
  const group = { eventId: 'legacy_penalty', articleId: 'militia_sweep_officer', xpKey: '', name: 'Militia Sweep Officer', total: -150, lines: [row] };
  const output = context.xpAwardRowHtml(group, { eventId: 'legacy_penalty', partyTotal: -150, rank: 3 });
  assert.ok(output.includes('-150'));
  assert.ok(!output.includes('+-'));
  assert.ok(!output.includes('--share:-'));
  assert.ok(output.includes('adjustment'));
  assert.ok(output.includes('Reputation Penalty'));
});

console.log(`ALL ROOT XP INTEGRATION TESTS PASS (${passed} checks)`);
