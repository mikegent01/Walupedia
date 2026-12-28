#!/usr/bin/env node
// Post pending XP: move awards that are filed on an event or battle but not
// yet in the ledger into the real totals.
//
//   node tools/post-pending-xp.mjs           list what is pending (writes nothing)
//   node tools/post-pending-xp.mjs --write   count it
//   node tools/post-pending-xp.mjs --check   exit 1 if anything is still pending
//
// One award lands in three places, which must agree:
//   xp.html     PLAYERS[key].entries + currentXP / level / nextXP
//   index.html  XP_SUMMARY (the totals the wiki and the Foundry sheets read)
//   index.html  XP_EVENT_AWARDS (what marks the award as confirmed)
//
// An award filed on both an event and its battle record is counted once; the
// second filing is remembered in the entry's `mirrorIds`. Running it twice
// changes nothing.
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../Reputation-Matrix2/app/core/xp-records.js'; // classic script: sets globalThis.WalupediaXP

const root = new URL('../', import.meta.url);
const file = path => fileURLToPath(new URL(path, root));
const XP = globalThis.WalupediaXP;
const write = process.argv.includes('--write');
const check = process.argv.includes('--check');
const PAGE = 'Reputation-Matrix2/app/pages/standalone/xp.html';

function load(path) {
  const raw = readFileSync(file(path), 'utf8');
  return { path, crlf: raw.includes('\r\n'), text: raw.replace(/\r\n/g, '\n') };
}
// Windows briefly locks files that a server or scanner is reading.
async function retry(action) {
  for (let left = 20; ; left--) {
    try { return action(); } catch (error) {
      if (!left) throw error;
      await new Promise(done => setTimeout(done, 250));
    }
  }
}
// Both ledgers or neither: back up, write, and restore on any failure.
async function saveAll(docs) {
  for (const doc of docs) copyFileSync(file(doc.path), file(doc.path) + '.xpbak');
  try {
    for (const doc of docs) await retry(() => writeFileSync(file(doc.path), doc.crlf ? doc.text.replace(/\n/g, '\r\n') : doc.text));
  } catch (error) {
    for (const doc of docs) await retry(() => copyFileSync(file(doc.path) + '.xpbak', file(doc.path)));
    for (const doc of docs) rmSync(file(doc.path) + '.xpbak', { force: true });
    throw error;
  }
  for (const doc of docs) await retry(() => rmSync(file(doc.path) + '.xpbak', { force: true }));
}
function records(name) {
  const data = JSON.parse(readFileSync(file(`Reputation-Matrix2/data/${name}.json`), 'utf8'));
  return Array.isArray(data) ? data : data[name] || Object.values(data).find(Array.isArray) || [];
}
function fail(message) {
  console.error('post-pending-xp: ' + message);
  process.exit(1);
}
function replaceOnce(text, pattern, value) {
  if (!pattern.test(text)) fail(`expected ${pattern} in the block being edited`);
  return text.replace(pattern, value);
}
const indent = (value, spaces) => JSON.stringify(value, null, 2).split('\n').map(line => ' '.repeat(spaces) + line).join('\n');

// Same table as xpLevelFromTotal() in xp.html.
const THRESHOLDS = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
function progression(total, player) {
  if (total < player.nextXP) return { level: player.level, nextXP: player.nextXP };
  let level = 1;
  THRESHOLDS.forEach((floor, i) => { if (total >= floor) level = i + 1; });
  return { level, nextXP: THRESHOLDS[level] || Math.ceil((total + 1) / 5000) * 5000 };
}

const page = load(PAGE);
const index = load('index.html');
const players = XP.extractInlineObject(page.text, 'PLAYERS');
const wikiIds = XP.extractInlineObject(page.text, 'WIKI_ARTICLE_IDS');
const summary = XP.extractInlineObject(index.text, 'XP_SUMMARY');
const registry = XP.extractInlineObject(index.text, 'XP_EVENT_AWARDS');
if (!players || !wikiIds || !summary || !registry) fail('could not read the ledgers');

const aliases = {};
Object.entries(summary).forEach(([key, row]) => { if (row.xpKey && row.xpKey !== key) aliases[key] = row.xpKey; });
const rows = XP.collectAwardRows({ registry, events: records('events'), battles: records('battles'), majorBattles: records('majorBattles') });
const { views } = XP.buildDossierViews(players, rows, { summary, aliases, wikiIds });

const changes = [];
for (const [key, view] of Object.entries(views)) {
  if (!view.pending.length) continue;
  const player = players[key];
  const entries = player.entries.map(entry => ({ ...entry }));
  const posted = [];
  let gained = 0, mirrors = 0;
  for (const row of view.pending) {
    const xp = XP.amountOf(row);
    const twin = entries.find(entry => entry.recordId && entry.recordId !== row.eventId &&
      !(entry.mirrorIds || []).includes(row.eventId) && Number(entry.xp) === xp &&
      XP.categoryMatches(entry.cat, row.cat || row.type) && XP.titleKey(entry.title) === XP.titleKey(row.title));
    if (twin) {
      twin.mirrorIds = [...(twin.mirrorIds || []), row.eventId];
      mirrors++;
      continue;
    }
    const record = row.record || {};
    const entry = { cat: XP.categoryOf(row), xp, title: row.title, desc: row.desc || row.reason || '', date: row.date || record.date || '' };
    if (Number(row.dateSort || record.dateSort)) entry.dateSort = Number(row.dateSort || record.dateSort);
    entry.recordId = row.eventId;
    entry.recordKind = row.recordKind;
    // Filing order within the events store; battles count on their own scale.
    if (row.recordKind === 'events') entry.recordOrder = row.recordOrder;
    entries.push(entry);
    posted.push(row);
    gained += xp;
  }
  const total = player.currentXP + gained;
  changes.push({ key, player, entries, posted, mirrors, gained, total, ...progression(total, player) });
}

if (!changes.length) {
  console.log('post-pending-xp: ok - nothing pending');
  process.exit(0);
}
for (const c of changes) {
  console.log(`${c.key.padEnd(16)} ${String(c.player.currentXP).padStart(6)} + ${String(c.gained).padStart(5)} = ${String(c.total).padStart(6)}  (${c.posted.length} awards` +
    `${c.mirrors ? `, ${c.mirrors} duplicate filings skipped` : ''})${c.level !== c.player.level ? `  LEVEL ${c.player.level} -> ${c.level}` : ''}`);
}
console.log(`${changes.reduce((n, c) => n + c.posted.length, 0)} awards, ${changes.reduce((n, c) => n + c.gained, 0)} XP, ${changes.reduce((n, c) => n + c.mirrors, 0)} duplicate filings`);
if (!write) {
  console.log(check ? 'post-pending-xp: awards are still pending' : 'Nothing written. Re-run with --write to count them.');
  process.exit(check ? 1 : 0);
}

for (const { key, player, entries, posted, total, level, nextXP } of changes) {
  // Dossier page: splice this player's block, leave the rest byte-for-byte.
  const base = page.text.indexOf('const PLAYERS = {');
  const start = page.text.indexOf(`\n  ${JSON.stringify(key)}: {\n`, base);
  const end = page.text.indexOf('\n  }', start);
  if (base < 0 || start < 0 || end < 0) fail(`no PLAYERS block for ${key}`);
  let block = page.text.slice(start, end);
  block = replaceOnce(block, /\n    "currentXP": [\d.]+/, `\n    "currentXP": ${total}`);
  block = replaceOnce(block, /\n    "level": \d+/, `\n    "level": ${level}`);
  block = replaceOnce(block, /\n    "nextXP": \d+/, `\n    "nextXP": ${nextXP}`);
  const list = '[\n' + entries.map(entry => indent(entry, 6)).join(',\n') + '\n    ]';
  block = replaceOnce(block, /\n    "entries": \[(?:\]|[\s\S]*?\n    \])/, () => `\n    "entries": ${list}`);
  page.text = page.text.slice(0, start) + block + page.text.slice(end);

  for (const row of Object.values(summary).filter(item => item.xpKey === key)) {
    if (row.currentXP > total) fail(`${key}: XP_SUMMARY (${row.currentXP}) is ahead of the dossier (${total}); reconcile by hand`);
    Object.assign(row, { level, currentXP: total, nextXP, remainingXP: nextXP - total, entryCount: entries.length });
  }
  for (const row of posted) (registry[row.eventId] ||= []).push(row.award);
}

// Swap the object literal on `declaration`, refusing if doing so would reformat
// anything other than indentation.
function replaceObject(doc, declaration, end, value, space) {
  const from = doc.text.indexOf(declaration) + declaration.length;
  const to = doc.text.indexOf(end, from) + end.length - 1;
  const before = doc.text.slice(from, to);
  const same = JSON.stringify(JSON.parse(before), null, space);
  const flat = text => text.replace(/^[ \t]+|[ \t]+$/gm, '');
  if (flat(before) !== flat(same)) fail(`${declaration} is not in its usual format; nothing written`);
  doc.text = doc.text.slice(0, from) + JSON.stringify(value, null, space) + doc.text.slice(to);
}
replaceObject(index, 'const XP_SUMMARY=', '};', summary);
replaceObject(index, 'const XP_EVENT_AWARDS = ', '\n};', registry, 2);
if (!XP.extractInlineObject(page.text, 'PLAYERS')) fail('the edited dossiers do not parse; nothing written');
await saveAll([page, index]);
console.log('Written. Next: python3 tools/promote-player-sheets.py && python3 tools/build-character-sheets.py');
