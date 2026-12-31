/*
 * XP source records and dossier reconciliation.
 *
 * This file is deliberately a classic-script UMD module: index.html and the
 * standalone XP ledger can both load it without a framework or a build step.
 * It only reads data. In particular, it never adds preview awards to a
 * player's currentXP or entries.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.WalupediaXP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function normalizeId(value) {
    if (value && typeof value === 'object') {
      value = value.xpKey || value.articleId || value.character || value.id || value.name || '';
    }
    return String(value == null ? '' : value)
      .trim().toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function amountOf(award) {
    const value = Number(award && (award.xp != null ? award.xp : award.amount));
    return Number.isFinite(value) ? value : 0;
  }

  function categoryOf(award) {
    return String((award && (award.cat || award.type)) || 'uncategorized')
      .trim().toLowerCase()
      .replace(/\s+xp$/i, '')
      .replace(/[\s_]+/g, '_');
  }

  function categoryMatches(a, b) {
    const left = categoryOf({ cat: a });
    const right = categoryOf({ cat: b });
    if (left === right) return true;
    // `control` is not a dossier category; those awards are filed as technique.
    const aliases = { arcane: 'magic', magic: 'arcane', control: 'technique' };
    return aliases[left] === right || aliases[right] === left;
  }

  function formatSigned(value) {
    const number = Number(value);
    const amount = Number.isFinite(number) ? number : 0;
    return `${amount < 0 ? '-' : '+'}${Math.abs(amount).toLocaleString()}`;
  }

  function titleKey(value) {
    return String(value == null ? '' : value)
      .replace(/^(?:battle record|battle|event|trial|location\/campaign|campaign|collection)\s*(?:[—:-]\s*|:)?\s*/i, '')
      .replace(/&/g, ' and ')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
  }

  function titlesMatch(a, b) {
    const left = titleKey(a);
    const right = titleKey(b);
    if (!left || !right) return false;
    return left === right || left.startsWith(right + ' ') || right.startsWith(left + ' ');
  }

  function awardSignature(award) {
    const person = (award && (award.xpKey || award.character || award.articleId || award.name)) || '';
    return JSON.stringify([
      normalizeId(person),
      normalizeId(award && award.articleId),
      categoryOf(award),
      amountOf(award)
    ]);
  }

  function asRecords(value) {
    return Array.isArray(value) ? value.filter(Boolean) : [];
  }

  function recordKind(record) {
    return record && record.__xpKind ? record.__xpKind : 'events';
  }

  /*
   * Collect source rows without changing their meaning. Registry rows are
   * confirmed source awards; record rows are previews unless a registry mirror
   * exists. A mirror is identified within one record by person/category/amount.
   * Duplicate rows within the same source are retained: two identical awards
   * can be two legitimate ledger lines.
   */
  function collectAwardRows(input) {
    input = input || {};
    const registry = input.registry && typeof input.registry === 'object' ? input.registry : {};
    const groups = [
      ['events', asRecords(input.events)],
      ['battles', asRecords(input.battles)],
      ['majorBattles', asRecords(input.majorBattles)]
    ];
    const records = [];
    const recordById = new Map();
    groups.forEach(([kind, rows]) => rows.forEach((record, recordIndex) => {
      const row = Object.assign({}, record, { __xpKind: kind, __xpRecordIndex: recordIndex });
      records.push(row);
      if (record && record.id && !recordById.has(String(record.id))) recordById.set(String(record.id), row);
    }));

    const rows = [];
    function add(award, source, recordId, kind, record) {
      if (!award || typeof award !== 'object') return;
      const id = String(recordId || '');
      const actualKind = kind === 'registry'
        ? (recordById.get(id) ? recordKind(recordById.get(id)) : 'events')
        : kind;
      const sourceRecord = record || recordById.get(id) || null;
      const row = Object.assign({}, award, {
        award,
        eventId: id,
        recordId: id,
        recordKind: actualKind,
        recordOrder: sourceRecord && Number.isFinite(Number(sourceRecord.__xpRecordIndex)) ? Number(sourceRecord.__xpRecordIndex) : -1,
        source,
        sources: [source],
        pending: source === 'record',
        record: sourceRecord,
        title: award.title || (record && (record.title || record.name)) || id,
        date: award.date != null ? award.date : (record && typeof record.date === 'string' ? record.date : ''),
        recordDate: record && record.date
      });
      const previous = rows.find(candidate =>
        candidate.eventId === id &&
        candidate.source !== source &&
        !(candidate.sources || []).includes(source) &&
        awardSignature(candidate) === awardSignature(row)
      );
      if (previous) {
        previous.sources = [...new Set([...(previous.sources || []), source])];
        previous.pending = !previous.sources.includes('registry');
        if (!previous.record && row.record) previous.record = row.record;
        ['desc', 'dateSort', 'date'].forEach(field => {
          if (previous[field] == null && row[field] != null) previous[field] = row[field];
        });
        return;
      }
      rows.push(row);
    }

    Object.entries(registry).forEach(([eventId, awards]) => {
      asRecords(awards).forEach(award => add(award, 'registry', eventId, 'registry', recordById.get(String(eventId))));
    });
    records.forEach(record => {
      asRecords(record.xpAwards).forEach(award => add(award, 'record', record.id, recordKind(record), record));
    });
    return rows;
  }

  /* Event panels retain their linked-session fallback. Aggregation uses the
   * rows from collectAwardRows directly, so linked fallback cannot double-count. */
  function awardsForEvent(input, eventId) {
    const rows = collectAwardRows(input);
    const direct = rows.filter(row => row.eventId === String(eventId));
    if (direct.length) return direct;
    const records = [
      ...asRecords(input && input.events),
      ...asRecords(input && input.battles),
      ...asRecords(input && input.majorBattles)
    ];
    const linkedIds = new Set(records.filter(record => {
      const links = [...(record.relatedArticles || []), ...(record.keyBattles || [])];
      return links.includes(eventId);
    }).map(record => String(record.id)));
    const seen = new Set();
    return rows.filter(row => row.source === 'record' && linkedIds.has(row.recordId))
      .filter(row => {
        const key = awardSignature(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(row => Object.assign({}, row, { eventId: String(eventId), sourceEventId: row.eventId }));
  }

  function isPlaceholder(player) {
    return !!player && Number(player.currentXP || 0) === 0 && asRecords(player.entries).length === 0;
  }

  function unique(values) {
    return [...new Set(values.filter(Boolean))];
  }

  /*
   * Resolve an award to a standalone PLAYERS key. Exact xpKey matching is
   * intentionally first: articleId is not a person key (Dan is the important
   * example). Archive article mappings and manual aliases are fallbacks. If
   * two real dossiers still claim one award, return no key and the candidates.
   */
  function resolveAwardPlayer(award, players, options) {
    options = options || {};
    players = players && typeof players === 'object' ? players : {};
    const keys = Object.keys(players);
    const byNorm = new Map();
    keys.forEach(key => {
      const id = normalizeId(key);
      if (!byNorm.has(id)) byNorm.set(id, []);
      byNorm.get(id).push(key);
    });
    const exact = value => {
      const id = normalizeId(value);
      return id && byNorm.has(id) ? byNorm.get(id) : [];
    };
    const xpMatches = value => {
      const id = normalizeId(value);
      return id ? keys.filter(key => normalizeId(players[key] && players[key].xpKey) === id) : [];
    };
    const summaryFor = value => {
      const id = normalizeId(value);
      if (!id || !options.summary) return null;
      const direct = options.summary[value] || options.summary[String(value || '')];
      if (direct) return direct;
      const entry = Object.entries(options.summary).find(([key, value]) => normalizeId(key) === id || normalizeId(value && value.xpKey) === id);
      return entry ? entry[1] : null;
    };
    const aliasTarget = value => {
      const id = normalizeId(value);
      if (!id || !options.aliases) return null;
      const raw = options.aliases[value] || options.aliases[id] || options.aliases[String(value || '')];
      if (!raw) return null;
      const target = exact(raw);
      if (target.length === 1) return target[0];
      const xp = xpMatches(raw);
      if (xp.length === 1) return xp[0];
      return null;
    };
    const articleCandidates = value => {
      const id = normalizeId(value);
      if (!id || !options.wikiIds) return [];
      const result = [];
      Object.entries(options.wikiIds).forEach(([playerKey, articleId]) => {
        if (normalizeId(articleId) === id && players[playerKey]) result.push(playerKey);
      });
      return unique(result);
    };
    const nameMatches = value => {
      const id = normalizeId(value);
      if (!id) return [];
      const matches = keys.filter(key => {
        const player = players[key] || {};
        return normalizeId(player.name) === id || asRecords(player.aliases).some(alias => normalizeId(alias) === id);
      });
      // Do not silently choose a populated dossier when an empty roster
      // alias has the same display name. The caller must report the review.
      return unique(matches);
    };
    const result = (key, method, candidates) => ({ key: key || null, method: key ? method : 'unresolved', ambiguous: !key && (candidates || []).length > 1, candidates: unique(candidates || []) });
    const ambiguous = (candidates, reason) => Object.assign(result(null, 'ambiguous', candidates), { reason });
    const archiveMapped = value => {
      const archive = summaryFor(value);
      const mappedXp = archive && archive.xpKey;
      if (!mappedXp) return [];
      const exactMapped = exact(mappedXp);
      return exactMapped.length === 1 ? exactMapped : xpMatches(mappedXp);
    };
    const manualMapped = value => {
      const target = aliasTarget(value);
      return target ? [target] : [];
    };
    const mappedCandidates = value => unique([...archiveMapped(value), ...manualMapped(value)]);
    const populatedAlias = value => {
      const mapped = mappedCandidates(value);
      if (mapped.length !== 1 || isPlaceholder(players[mapped[0]])) return null;
      return mapped[0];
    };

    const xpKey = normalizeId(award && award.xpKey);
    const articleId = normalizeId(award && (award.articleId || award.character));
    const articleExact = exact(articleId);
    const xpExact = exact(xpKey);
    if (xpExact.length === 1) {
      const exactKey = xpExact[0];
      // A populated exact key is the most specific identity. In particular,
      // the archive's dan -> originaldan alias must not capture Dan's own
      // awards. Only an empty archive/roster alias may follow an explicit map.
      if (!isPlaceholder(players[exactKey])) return result(exactKey, 'xpKey', xpExact);
      const alias = populatedAlias(xpKey);
      if (alias && alias !== exactKey) return result(alias, 'archive alias', [alias]);
      const mapped = mappedCandidates(xpKey);
      if (mapped.length > 1) return ambiguous(mapped, 'empty xpKey alias maps to more than one dossier');
      return result(exactKey, 'xpKey', xpExact);
    }
    if (xpExact.length > 1) return ambiguous(xpExact, 'xpKey matches more than one standalone dossier');

    const xpPlayer = xpMatches(xpKey);
    if (xpPlayer.length === 1) {
      const playerKey = xpPlayer[0];
      if (!isPlaceholder(players[playerKey])) {
        const articlePlayer = articleExact[0];
        if (!articlePlayer || articlePlayer === playerKey || isPlaceholder(players[articlePlayer])) {
          return result(playerKey, 'xpKey', xpPlayer);
        }
        const archive = summaryFor(articleId);
        if (!archive || normalizeId(archive.xpKey) === xpKey) return result(playerKey, 'xpKey', xpPlayer);
      } else {
        const alias = populatedAlias(xpKey);
        if (alias && alias !== playerKey) return result(alias, 'archive alias', [alias]);
      }
    }
    if (xpPlayer.length > 1) return ambiguous(xpPlayer, 'xpKey matches more than one standalone dossier');

    const archive = summaryFor(articleId);
    const mapped = mappedCandidates(articleId);
    if (xpKey && articleExact.length === 1 && mapped.length === 1 && mapped[0] !== articleExact[0] && !isPlaceholder(players[articleExact[0]])) {
      return ambiguous(unique([...articleExact, ...mapped]), 'xpKey and articleId identify different dossiers');
    }
    if (!xpKey && articleExact.length === 1 && mapped.length === 1 && mapped[0] !== articleExact[0] && !isPlaceholder(players[articleExact[0]])) {
      return ambiguous(unique([...articleExact, ...mapped]), 'articleId is shared by different dossiers');
    }
    if (mapped.length === 1) return result(mapped[0], 'articleId', mapped);
    if (mapped.length > 1) return ambiguous(mapped, 'articleId maps to more than one xpKey');

    if (articleExact.length === 1) return result(articleExact[0], 'articleId', articleExact);
    if (articleExact.length > 1) return ambiguous(articleExact, 'articleId matches more than one standalone dossier');

    const alias = aliasTarget(xpKey) || aliasTarget(articleId) || aliasTarget(award && award.name);
    if (alias) return result(alias, 'manual alias', [alias]);

    const wiki = articleCandidates(articleId);
    if (wiki.length === 1) return result(wiki[0], 'article mapping', wiki);
    if (wiki.length > 1) return ambiguous(wiki, 'article mapping is shared by different dossiers');

    const names = nameMatches(award && award.name);
    if (names.length === 1) return result(names[0], 'name', names);
    if (names.length > 1) return ambiguous(names, 'name matches more than one dossier');

    const candidates = unique([...xpExact, ...xpPlayer, ...articleExact, ...mapped, ...wiki, ...names]);
    return result(null, 'unresolved', candidates);
  }

  function entriesMatchAward(entry, award) {
    if (!entry || !award) return false;
    if (Number(entry.xp != null ? entry.xp : entry.amount) !== amountOf(award)) return false;
    if (!categoryMatches(entry.cat || entry.type, award.cat || award.type)) return false;
    const entryRecord = entry.eventId || entry.recordId || entry.sourceId;
    if (entryRecord && award.eventId && String(entryRecord) !== String(award.eventId) &&
      !(entry.mirrorIds || []).includes(award.eventId)) return false;
    return titlesMatch(entry.title, award.title);
  }

  /* Build all dossier views in one pass so ambiguous awards are reported once,
   * rather than being silently assigned to whichever player renders first. */
  function buildDossierViews(players, rows, options) {
    players = players && typeof players === 'object' ? players : {};
    rows = Array.isArray(rows) ? rows : [];
    const views = {};
    Object.keys(players).forEach(key => {
      views[key] = {
        playerKey: key,
        confirmed: [],
        pending: [],
        review: [],
        matchedEntryIndexes: [],
        pendingXP: 0,
        reviewXP: 0,
        confirmedSourceXP: 0
      };
    });
    const unresolved = [];
    const matched = new Map(Object.keys(players).map(key => [key, new Set()]));
    rows.forEach(row => {
      const resolution = resolveAwardPlayer(row, players, options);
      if (!resolution.key || !views[resolution.key]) {
        unresolved.push({ row, resolution });
        return;
      }
      const view = views[resolution.key];
      const entries = asRecords(players[resolution.key].entries);
      const matches = [];
      entries.forEach((entry, index) => { if (entriesMatchAward(entry, row)) matches.push(index); });
      const available = matches.filter(index => !matched.get(resolution.key).has(index));
      const item = Object.assign({}, row, {
        playerKey: resolution.key,
        resolution,
        matchedEntries: available.length ? [available[0]] : [],
        candidateEntryIndexes: matches
      });
      if (available.length) {
        // One source row confirms one ledger line. If two identical entries
        // exist, a second identical source row can confirm the second one.
        item.status = 'confirmed';
        view.confirmed.push(item);
        view.confirmedSourceXP += amountOf(row);
        matched.get(resolution.key).add(available[0]);
      } else if (matches.length) {
        item.status = 'review';
        item.reviewReason = 'duplicate source match; ledger line already confirmed';
        view.review.push(item);
        view.reviewXP += amountOf(row);
      } else if ((row.sources || [row.source]).includes('registry')) {
        item.status = 'registry-review';
        view.review.push(item);
        view.reviewXP += amountOf(row);
      } else {
        item.status = 'pending';
        view.pending.push(item);
        view.pendingXP += amountOf(row);
      }
    });
    Object.keys(views).forEach(key => { views[key].matchedEntryIndexes = [...matched.get(key)].sort((a, b) => a - b); });
    return { views, unresolved, rows };
  }

  function recordRoute(recordId, kind) {
    const id = encodeURIComponent(String(recordId || ''));
    return (kind === 'majorBattles' ? '#/mbattle/' : '#/article/') + id;
  }

  function archiveHref(recordId, kind, archive) {
    return String(archive || '../../../../index.html') + recordRoute(recordId, kind);
  }

  /* Convert legacy battlefield.html#/... links without carrying the
   * hash-dropping redirect shell into the standalone ledger. */
  function directArchiveHref(href, archive) {
    const raw = String(href || '');
    const match = raw.match(/#(\/(?:article|mbattle)\/[^#]+)$/);
    if (!match) return raw;
    return String(archive || '../../../../index.html') + '#' + match[1];
  }

  /* Read the JSON object literals embedded in index.html without evaluating
   * the archive's large inline application. */
  function extractInlineObject(html, name) {
    const match = new RegExp('\\b(?:const|let|var)\\s+' + String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*=\\s*').exec(String(html || ''));
    if (!match) return null;
    const start = match.index + match[0].length;
    const source = String(html);
    const first = source.slice(start).search(/[\[{]/);
    if (first < 0) return null;
    const from = start + first;
    let depth = 0;
    let quote = null;
    let escaped = false;
    for (let i = from; i < source.length; i++) {
      const ch = source[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
      if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(source.slice(from, i + 1)); } catch (error) { return null; }
        }
      }
    }
    return null;
  }

  return {
    normalizeId,
    amountOf,
    categoryOf,
    categoryMatches,
    formatSigned,
    titleKey,
    titlesMatch,
    awardSignature,
    collectAwardRows,
    awardsForEvent,
    resolveAwardPlayer,
    entriesMatchAward,
    buildDossierViews,
    recordRoute,
    archiveHref,
    directArchiveHref,
    extractInlineObject
  };
});
