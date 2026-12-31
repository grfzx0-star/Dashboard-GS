export const DB_NAME = 'DashboardGS_DIMA_DB';
export const DB_VERSION = 2;
export const STORE = 'workspace_state';
export const KEY = 'primary_snapshot';
export const SCHEMA_VERSION = 3;

export const VERIFICATION_STATES = [
  'VERIFIED',
  'PENDING_VERIFICATION',
  'ASSUMPTION',
  'DEMO_DATA',
];

export const VALID_TRANSITIONS = {
  VERIFIED: [],
  PENDING_VERIFICATION: ['VERIFIED', 'ASSUMPTION', 'DEMO_DATA'],
  ASSUMPTION: ['PENDING_VERIFICATION'],
  DEMO_DATA: [],
};

export function canTransition(from, to) {
  if (!VERIFICATION_STATES.includes(from) || !VERIFICATION_STATES.includes(to)) return false;
  return (VALID_TRANSITIONS[from] || []).includes(to);
}

export function validateTransition(record, to) {
  if (!record) return { ok: false, reason: 'record missing' };
  if (!canTransition(record.state, to)) {
    return { ok: false, reason: `invalid transition ${record.state} -> ${to}` };
  }
  if (to === 'VERIFIED') {
    const ref = (record.evidenceRef || '').trim();
    if (!ref) return { ok: false, reason: 'VERIFIED requires non-empty evidenceRef' };
  }
  return { ok: true };
}

/**
 * F-UI-1: project isolation must be visible in the UI, not only stored.
 * Returns the records that belong to the given project (or [] when none is active).
 */
export function filterByProject(items, projectId) {
  if (!projectId || !Array.isArray(items)) return [];
  return items.filter((x) => x && x.projectId === projectId);
}

export function initialSnapshot() {
  return {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    projects: [],
    activeProjectId: null,
    evidence: [],
    tasks: [],
    research: [],
    newsItems: [],
    verificationLogs: [],
    settings: { language: 'en', theme: 'light' },
  };
}

export function validateSnapshot(obj) {
  if (!obj || typeof obj !== 'object') return { ok: false, reason: 'not object' };
  if (obj.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, reason: `schemaVersion must be ${SCHEMA_VERSION}` };
  }
  for (const f of ['projects', 'evidence', 'tasks', 'research', 'newsItems', 'verificationLogs']) {
    if (!Array.isArray(obj[f])) return { ok: false, reason: `${f} must be array` };
  }
  if (!obj.settings || typeof obj.settings !== 'object') {
    return { ok: false, reason: 'settings missing' };
  }
  if (!['en', 'de', 'ar'].includes(obj.settings.language)) {
    return { ok: false, reason: 'invalid language' };
  }
  for (const p of obj.projects) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      return { ok: false, reason: 'projects record is not an object' };
    }
  }
  for (const f of ['evidence', 'tasks', 'research', 'newsItems']) {
    for (const r of obj[f]) {
      // C-1: a null/primitive entry used to throw a TypeError instead of failing validation
      if (!r || typeof r !== 'object' || Array.isArray(r)) {
        return { ok: false, reason: `${f} record is not an object` };
      }
      if (typeof r.projectId !== 'string' || !r.projectId) {
        return { ok: false, reason: `${f} record missing projectId` };
      }
    }
  }

  // Phase 1 — unique, non-empty ids inside each collection.
  for (const collection of ['projects', 'evidence', 'tasks', 'research', 'newsItems', 'verificationLogs']) {
    const seen = new Set();
    for (const record of obj[collection]) {
      if (typeof record.id !== 'string' || !record.id.trim()) {
        return { ok: false, reason: `MISSING_ID: ${collection} record has no id` };
      }
      if (seen.has(record.id)) {
        return { ok: false, reason: `DUPLICATE_ID: ${collection} has a duplicate id "${record.id}"` };
      }
      seen.add(record.id);
    }
  }

  // Phase 1 — referential integrity: every projectId must exist.
  const projectIds = new Set(obj.projects.map((p) => p.id));
  for (const f of ['evidence', 'tasks', 'research', 'newsItems']) {
    for (const r of obj[f]) {
      if (!projectIds.has(r.projectId)) {
        return { ok: false, reason: `INVALID_PROJECT_REFERENCE: ${f} record "${r.id || '?'}" refers to unknown projectId "${r.projectId}"` };
      }
    }
  }
  if (obj.activeProjectId !== null && !projectIds.has(obj.activeProjectId)) {
    return { ok: false, reason: `INVALID_ACTIVE_PROJECT: activeProjectId "${obj.activeProjectId}" must be null or an existing project` };
  }

  // Phase 1 — the verification state rules apply to evidence too, not just
  // to the import path: a VERIFIED record needs something to verify against.
  for (const e of obj.evidence) {
    if (!VERIFICATION_STATES.includes(e.state)) {
      return { ok: false, reason: `invalid verification state ${e.state}` };
    }
    if (e.state === 'VERIFIED' && !(e.evidenceRef || '').trim()) {
      return { ok: false, reason: `VERIFIED_WITHOUT_EVIDENCE: evidence "${e.id}" is VERIFIED but has no evidenceRef` };
    }
  }

  // Phase 1 — verification log records must be structurally complete.
  const evidenceIds = new Set(obj.evidence.map((e) => e.id));
  for (const log of obj.verificationLogs) {
    if (!log || typeof log !== 'object' || Array.isArray(log)) {
      return { ok: false, reason: 'INVALID_VERIFICATION_LOG: record is not an object' };
    }
    if (!VERIFICATION_STATES.includes(log.from) || !VERIFICATION_STATES.includes(log.to)) {
      return { ok: false, reason: `INVALID_VERIFICATION_LOG: "${log.id || '?'}" has an invalid transition ${log.from} -> ${log.to}` };
    }
    // R-02: a known pair of states is not enough — the transition must be allowed.
    // A log may only claim the pre-D8a exemption if it really is that record.
    if (isImportResetLog(log)) {
      // a demotion recorded by the import path is not a state-machine move
    } else if (log.legacy) {
      if (!isLegacyDemoLog(log)) {
        return { ok: false, reason: `INVALID_LEGACY_LOG: "${log.id || '?'}" claims the legacy exemption but is not a DEMO_DATA log` };
      }
    } else if (!canTransition(log.from, log.to)) {
      return { ok: false, reason: `INVALID_TRANSITION: "${log.id || '?'}" cannot go from ${log.from} to ${log.to}` };
    }
    if (typeof log.evidenceId !== 'string' || !log.evidenceId.trim()) {
      return { ok: false, reason: `INVALID_VERIFICATION_LOG: "${log.id || '?'}" has no evidenceId` };
    }
    // R-01: the log must point at an evidence record that actually exists.
    if (!evidenceIds.has(log.evidenceId)) {
      return { ok: false, reason: `INVALID_VERIFICATION_LOG: "${log.id || '?'}" refers to unknown evidenceId "${log.evidenceId}"` };
    }
    if (typeof log.timestamp !== 'number' || !Number.isFinite(log.timestamp)) {
      return { ok: false, reason: `INVALID_VERIFICATION_LOG: "${log.id || '?'}" has no numeric timestamp` };
    }
  }

  for (const n of obj.newsItems) {
    if (typeof n.title !== 'string' || !n.title.trim()) {
      return { ok: false, reason: 'news item missing title' };
    }
    if (!VERIFICATION_STATES.includes(n.verificationState)) {
      return { ok: false, reason: `invalid news verificationState ${n.verificationState}` };
    }
    if (n.verificationState === 'VERIFIED' && !(n.evidenceRef || '').trim()) {
      return { ok: false, reason: 'VERIFIED news item requires a non-empty evidenceRef' };
    }
    if (n.url) {
      if (typeof n.url !== 'string') return { ok: false, reason: 'news url must be a string' };
      try {
        const parsed = new URL(n.url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return { ok: false, reason: `news url scheme not allowed: ${parsed.protocol}` };
        }
      } catch {
        return { ok: false, reason: 'news url is not a valid URL' };
      }
    }
    if (n.publishedAt && !isValidPublishedAt(String(n.publishedAt))) {
      return { ok: false, reason: 'news publishedAt must be a valid YYYY-MM or YYYY-MM-DD date' };
    }
  }

  // Phase 1 — research follows the same date and url rules as news.
  for (const r of obj.research) {
    if (r.date && !isValidPublishedAt(String(r.date))) {
      return { ok: false, reason: `research "${r.id}" date must be a valid YYYY-MM or YYYY-MM-DD date` };
    }
    if (r.url) {
      if (typeof r.url !== 'string') return { ok: false, reason: 'research url must be a string' };
      try {
        const parsed = new URL(r.url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return { ok: false, reason: `research url scheme not allowed: ${parsed.protocol}` };
        }
      } catch {
        return { ok: false, reason: 'research url is not a valid URL' };
      }
    }
  }

  return { ok: true };
}
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
}

export async function loadState() {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/**
 * R-03: compare-and-set inside ONE readwrite transaction.
 * Reads the stored revision, writes only when it still matches what the caller
 * based its change on, and bumps the revision in the same transaction.
 */
export async function saveStateIfRevision(next, expectedRevision) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const req = store.get(KEY);
      let written = false;
      let currentRevision = 0;

      req.onsuccess = () => {
        const current = req.result || null;
        currentRevision = current && typeof current.revision === 'number' ? current.revision : 0;
        if (currentRevision !== expectedRevision) return; // conflict: write nothing
        store.put({ ...next, revision: expectedRevision + 1 }, KEY);
        written = true;
      };

      tx.oncomplete = () => resolve(
        written ? { ok: true, revision: expectedRevision + 1 } : { ok: false, currentRevision }
      );
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('tx aborted'));
    });
  } finally {
    db.close();
  }
}

export async function saveState(state) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(state, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('tx aborted'));
    });
  } finally {
    db.close();
  }
}

export const CORRUPT_BACKUP_KEY = 'corrupt_snapshot_latest';

async function putRaw(key, value) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('tx aborted'));
    });
  } finally {
    db.close();
  }
}

export async function loadRaw(key) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/**
 * Upgrade an older stored snapshot to the current schema.
 * v2 -> v3: adds the `newsItems` collection (F-DATA-2).
 */
export function migrateSnapshot(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (obj.schemaVersion === 2) {
    return {
      ...obj,
      schemaVersion: SCHEMA_VERSION,
      newsItems: Array.isArray(obj.newsItems) ? obj.newsItems : [],
    };
  }
  return obj;
}

/**
 * D8a: DEMO_DATA became a terminal state. Verification logs written before that
 * decision may still carry a transition out of DEMO_DATA; they are marked
 * `legacy` so the history is preserved and not re-judged by the new rule.
 */
export const D8A_DATE = '2026-12-18T00:00:00Z';

/**
 * The one transition that was legal before D8a. A log already stored locally is
 * kept whatever its date, so no existing workspace is reset on upgrade.
 */
/** A structural import_reset: exactly the demotion the import path records. */
export function isImportResetLog(log) {
  return !!log
    && log.event === 'import_reset'
    && log.from === 'VERIFIED'
    && log.to === 'PENDING_VERIFICATION'
    && log.reason === 'import_reset'
    && log.actor === 'import';
}

export function isLegacyDemoLog(log) {
  return !!log
    && log.from === 'DEMO_DATA'
    && typeof log.timestamp === 'number'
    && Number.isFinite(log.timestamp);
}

export function markLegacyLogs(obj) {
  if (!obj || !Array.isArray(obj.verificationLogs)) return obj;
  let changed = false;
  const verificationLogs = obj.verificationLogs.map((log) => {
    if (isLegacyDemoLog(log) && !log.legacy) {
      changed = true;
      return { ...log, legacy: true };
    }
    return log;
  });
  return changed ? { ...obj, verificationLogs } : obj;
}

function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const DATE_RE = /^\d{4}-(\d{2})(?:-(\d{2}))?$/;

/**
 * Strict calendar check for `publishedAt`. The shape `YYYY-MM(-DD)` is not
 * enough — 2026-99, 2026-13-40 and 2026-02-31 must be rejected.
 */
export function isValidPublishedAt(value) {
  if (typeof value !== 'string') return false;
  const s = value.trim();
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const year = Number(s.slice(0, 4));
  const month = Number(m[1]);
  if (month < 1 || month > 12) return false;
  if (m[2] === undefined) return true; // YYYY-MM
  const day = Number(m[2]);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= daysInMonth;
}

/**
 * Deterministic fallback id so a record without an id migrates exactly once.
 * Two independent 32-bit hashes (djb2 + FNV-1a) are concatenated → ~64-bit space
 * (AUD-12-03: a single 32-bit djb2 had a birthday bound of only ~54k records).
 */
function stableNewsId(projectId, headline, url) {
  const basis = `${projectId || ''}|${headline}|${url}`;
  let d = 5381;
  let f = 0x811c9dc5;
  for (let i = 0; i < basis.length; i += 1) {
    const c = basis.charCodeAt(i);
    d = ((d << 5) + d + c) >>> 0;
    f = Math.imul(f ^ c, 0x01000193) >>> 0;
  }
  return `news-auto-${d.toString(36)}-${f.toString(36)}`;
}

/** Content identity used for de-duplication (AUD-12-02): project + url + headline. */
function newsIdentity(projectId, url, headline) {
  return `${projectId || ''}|${String(url || '').trim().toLowerCase()}|${String(headline || '').trim().toLowerCase()}`;
}

/**
 * F-DATA-3 / PR #12: lift structured legacy news out of `research` into `newsItems`.
 *
 * - only records that already carry `headline` + a valid http(s) `url`
 * - idempotent: a record whose id already exists in `newsItems` is skipped
 * - the original `research` records are kept untouched
 * - `verificationState` is always DEMO_DATA and `evidenceRef` stays empty,
 *   so the VERIFIED rule (VERIFIED => evidenceRef) is never bypassed
 */
export function migrateLegacyNews(state) {
  if (!state || !Array.isArray(state.research) || !Array.isArray(state.newsItems)) return state;
  // ids are compared as strings (AUD-12-05) and content identity is tracked too
  const known = new Set(state.newsItems.map((n) => (n && n.id != null ? String(n.id) : '')));
  const knownContent = new Set(
    state.newsItems.map((n) => newsIdentity(n && n.projectId, n && n.url, n && n.title)),
  );
  const additions = [];

  for (const r of state.research) {
    if (!r || typeof r !== 'object') continue;
    const isNews = r.kind === 'news' || (typeof r.headline === 'string' && typeof r.url === 'string');
    if (!isNews) continue;

    const url = typeof r.url === 'string' ? r.url.trim() : '';
    if (!hostOf(url)) continue; // invalid or non-http(s) url → not migrated
    const date = typeof r.date === 'string' && isValidPublishedAt(r.date) ? r.date.trim() : '';
    const headline = (r.headline || r.title || '').trim();
    if (!headline) continue;

    // Deterministic id: an existing id is used as-is, otherwise the id is
    // derived from the record content so a second run cannot duplicate it.
    const id = r.id ? String(r.id) : stableNewsId(r.projectId, headline, url);
    if (known.has(id)) continue;
    const identity = newsIdentity(r.projectId, url, headline);
    if (knownContent.has(identity)) continue; // same news under a different id

    known.add(id);
    knownContent.add(identity);
    additions.push({
      id,
      projectId: r.projectId,
      title: headline,
      source: r.source || hostOf(url),
      publishedAt: date,
      summary: r.content || '',
      url,
      category: r.category || 'AI',
      verificationState: 'DEMO_DATA',
      evidenceRef: '',
    });
  }

  if (additions.length === 0) return state;
  return { ...state, newsItems: [...state.newsItems, ...additions] };
}

/**
 * AUD-12-04: the whole import pipeline as a pure function so the `importJson()`
 * handler can be covered by a unit test (parse → migrate v2 → migrate news → validate).
 */
export function prepareImport(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text));
  } catch {
    return { ok: false, reason: 'Invalid JSON: import rejected.' };
  }
  const migrated = migrateLegacyNews(migrateSnapshot(parsed));
  if (migrated && migrated.activeProjectId === undefined) migrated.activeProjectId = null;
  const prepared = prepareImportedState(migrated);
  const check = validateSnapshot(prepared);
  if (!check.ok) return { ok: false, reason: `Invalid snapshot: ${check.reason}` };
  return { ok: true, state: prepared };
}

/**
 * D10: nothing arrives as VERIFIED. Every imported VERIFIED record (evidence
 * and news) is demoted to PENDING_VERIFICATION and the evidence case records an
 * `import_reset` event, so the demotion is visible in the history.
 *
 * Imported flags are never trusted: `legacy`, `event` and `revision` are
 * stripped before the file is examined.
 */
export function prepareImportedState(state) {
  if (!state || typeof state !== 'object') return state;

  const now = Date.now();
  const logs = [];

  const evidence = (Array.isArray(state.evidence) ? state.evidence : []).map((e) => {
    if (!e || e.state !== 'VERIFIED') return e;           // DEMO_DATA stays DEMO_DATA
    logs.push({
      id: `import-reset-${typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${e.id}-${now}-${logs.length}-${Math.random().toString(16).slice(2)}`}`,
      evidenceId: e.id,
      from: 'VERIFIED',
      to: 'PENDING_VERIFICATION',
      reason: 'import_reset',
      actor: 'import',
      event: 'import_reset',
      timestamp: now,
    });
    return { ...e, state: 'PENDING_VERIFICATION' };
  });

  const newsItems = (Array.isArray(state.newsItems) ? state.newsItems : []).map((n) =>
    n && n.verificationState === 'VERIFIED'
      // keep a trace of the demotion on the record itself (D10 audit trail)
      ? { ...n, verificationState: 'PENDING_VERIFICATION', demotedFrom: 'VERIFIED', demotedAt: now }
      : n
  );

  const verificationLogs = [
    ...(Array.isArray(state.verificationLogs) ? state.verificationLogs : []).map((l) => {
      if (!l || typeof l !== 'object') return l;
      const { legacy, event, ...rest } = l;      // incoming flags are never trusted
      // A genuine import_reset keeps its event so a workspace can re-import
      // its own export; everything else loses the field.
      if (isImportResetLog(l)) return { ...rest, event: 'import_reset' };
      return isLegacyDemoLog(rest) ? { ...rest, legacy: true } : rest;
    }),
    ...logs,
  ];

  // revision is assigned locally, never taken from the file
  const { revision, ...rest } = state;
  return { ...rest, evidence, newsItems, verificationLogs };
}

export async function loadOrMigrate() {
  let existing;
  try {
    existing = await loadState();
  } catch (err) {
    console.warn('Failed to load state:', err);
    // F-DATA-1b: cannot distinguish "empty" from "unreadable" — refuse to reset
    throw new Error(
      `loadOrMigrate: failed to read state (${err && err.message ? err.message : err}); refusing to reset`,
    );
  }

  if (!existing) return initialSnapshot();

  const current = markLegacyLogs(migrateLegacyNews(migrateSnapshot(existing)));
  const check = validateSnapshot(current);
  if (check.ok) {
    if (current !== existing) {
      try {
        const expected = typeof existing.revision === 'number' ? existing.revision : 0;
        const res = await saveStateIfRevision(current, expected);
        if (res.ok) {
          return { ...current, revision: res.revision };
        }
        // lost the race — read the newer state instead of returning a stale one
        console.warn('Migration write skipped: another writer got there first.');
        const fresh = await loadState();
        if (fresh) {
          const candidate = markLegacyLogs(migrateLegacyNews(migrateSnapshot(fresh)));
          if (validateSnapshot(candidate).ok) return candidate;
        }
      } catch (err) {
        console.warn('Failed to persist migrated snapshot:', err);
      }
    }
    return current;
  }

  console.warn('Existing snapshot invalid:', check.reason);
  // F-DATA-1: preserve the discarded record before resetting.
  try {
    await putRaw(CORRUPT_BACKUP_KEY, {
      snapshot: existing,
      reason: check.reason,
      backedUpAt: Date.now(),
    });
  } catch (backupErr) {
    // F-DATA-1 failure path: never reset unless the backup was written.
    console.warn('Failed to back up invalid snapshot:', backupErr);
    throw new Error(
      `loadOrMigrate: refusing to reset, backup failed (${backupErr && backupErr.message ? backupErr.message : backupErr})`,
    );
  }
  return initialSnapshot();
}

export function appendVerificationLog(state, evidenceId, from, to, reason = '', actor = 'local') {
  return {
    ...state,
    verificationLogs: [
      ...state.verificationLogs,
      {
        id: crypto.randomUUID(),
        evidenceId,
        from,
        to,
        reason,
        actor,
        timestamp: Date.now(),
      },
    ],
  };
}

/**
 * Single source of truth for an evidence verification-state change (D-01).
 * Validates the transition, updates the record, and appends the log entry.
 * Pure: no I/O. Returns { ok: false, reason } or { ok: true, state }.
 */
export function applyTransition(state, evidenceId, to, reason = '', actor = 'local') {
  const record = state.evidence.find((e) => e.id === evidenceId);
  const check = validateTransition(record, to);
  if (!check.ok) return check;
  const updated = {
    ...state,
    evidence: state.evidence.map((e) =>
      e.id === evidenceId ? { ...e, state: to } : e),
  };
  return {
    ok: true,
    state: appendVerificationLog(updated, evidenceId, record.state, to, reason, actor),
  };
}
