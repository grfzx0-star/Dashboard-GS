import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DB_NAME,
  DB_VERSION,
  STORE,
  KEY,
  SCHEMA_VERSION,
  VERIFICATION_STATES,
  VALID_TRANSITIONS,
  canTransition,
  validateTransition,
  initialSnapshot,
  validateSnapshot,
  loadState,
  saveState,
  loadOrMigrate,
  appendVerificationLog,
  applyTransition,
  loadRaw,
  migrateSnapshot,
  migrateLegacyNews,
  isValidPublishedAt,
  prepareImport,
  filterByProject,
  CORRUPT_BACKUP_KEY,
} from './db.js';

function dropDatabase() {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

function validSnapshot() {
  const snapshot = initialSnapshot();
  snapshot.projects.push({ id: 'p1', name: 'Alpha' });
  snapshot.activeProjectId = 'p1';
  snapshot.evidence.push({
    id: 'e1',
    projectId: 'p1',
    title: 'Claim',
    state: 'PENDING_VERIFICATION',
    evidenceRef: 'EVD-001',
  });
  snapshot.tasks.push({ id: 't1', projectId: 'p1', title: 'Task' });
  snapshot.research.push({ id: 'r1', projectId: 'p1', title: 'Research' });
  return snapshot;
}

describe('schema constants', () => {
  it('exposes a coherent v3 schema', () => {
    expect(DB_NAME).toBe('DashboardGS_DIMA_DB');
    expect(DB_VERSION).toBe(2);
    expect(SCHEMA_VERSION).toBe(3);
    expect(STORE).toBe('workspace_state');
    expect(KEY).toBe('primary_snapshot');
  });

  it('defines exactly four verification states', () => {
    expect(VERIFICATION_STATES).toEqual([
      'VERIFIED',
      'PENDING_VERIFICATION',
      'ASSUMPTION',
      'DEMO_DATA',
    ]);
  });

  it('keeps VERIFIED terminal', () => {
    expect(VALID_TRANSITIONS.VERIFIED).toEqual([]);
  });
});

describe('canTransition', () => {
  it('allows PENDING_VERIFICATION -> VERIFIED', () => {
    expect(canTransition('PENDING_VERIFICATION', 'VERIFIED')).toBe(true);
  });

  it('blocks ASSUMPTION -> VERIFIED (must pass through PENDING)', () => {
    expect(canTransition('ASSUMPTION', 'VERIFIED')).toBe(false);
  });

  it('blocks DEMO_DATA -> VERIFIED directly', () => {
    expect(canTransition('DEMO_DATA', 'VERIFIED')).toBe(false);
  });

  it('rejects unknown states and self transitions', () => {
    expect(canTransition('BOGUS', 'VERIFIED')).toBe(false);
    expect(canTransition('PENDING_VERIFICATION', 'BOGUS')).toBe(false);
    expect(canTransition('PENDING_VERIFICATION', 'PENDING_VERIFICATION')).toBe(false);
    expect(canTransition('VERIFIED', 'PENDING_VERIFICATION')).toBe(false);
  });
});

describe('validateTransition', () => {
  it('rejects a missing record', () => {
    const result = validateTransition(null, 'VERIFIED');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('record missing');
  });

  it('requires a non-empty evidenceRef for VERIFIED', () => {
    expect(validateTransition({ state: 'PENDING_VERIFICATION' }, 'VERIFIED').ok).toBe(false);
    expect(validateTransition({ state: 'PENDING_VERIFICATION', evidenceRef: '   ' }, 'VERIFIED').ok).toBe(false);
    expect(validateTransition({ state: 'PENDING_VERIFICATION', evidenceRef: 'EVD-1' }, 'VERIFIED').ok).toBe(true);
  });

  it('reports the offending transition', () => {
    const result = validateTransition({ state: 'ASSUMPTION' }, 'VERIFIED');
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('ASSUMPTION -> VERIFIED');
  });

  it('allows ASSUMPTION -> PENDING_VERIFICATION without evidenceRef', () => {
    expect(validateTransition({ state: 'ASSUMPTION' }, 'PENDING_VERIFICATION').ok).toBe(true);
  });
});

describe('initialSnapshot + validateSnapshot', () => {
  it('produces a snapshot that validates', () => {
    const snapshot = initialSnapshot();
    expect(snapshot.schemaVersion).toBe(SCHEMA_VERSION);
    expect(validateSnapshot(snapshot)).toEqual({ ok: true });
  });

  it('rejects a wrong schemaVersion', () => {
    const snapshot = initialSnapshot();
    snapshot.schemaVersion = 1;
    expect(validateSnapshot(snapshot).ok).toBe(false);
  });

  it('rejects a collection that is not an array', () => {
    const snapshot = initialSnapshot();
    snapshot.tasks = {};
    expect(validateSnapshot(snapshot).ok).toBe(false);
  });

  it('rejects an unsupported language', () => {
    const snapshot = initialSnapshot();
    snapshot.settings.language = 'fr';
    expect(validateSnapshot(snapshot).ok).toBe(false);
  });

  it('rejects a record without projectId', () => {
    const snapshot = initialSnapshot();
    snapshot.tasks.push({ id: 't1', projectId: '' });
    expect(validateSnapshot(snapshot).ok).toBe(false);
  });

  it('rejects evidence with an unknown state', () => {
    const snapshot = initialSnapshot();
    snapshot.evidence.push({ id: 'e1', projectId: 'p1', state: 'MAYBE' });
    expect(validateSnapshot(snapshot).ok).toBe(false);
  });

  it('accepts a fully populated valid snapshot', () => {
    expect(validateSnapshot(validSnapshot())).toEqual({ ok: true });
  });

  it('rejects null and non-object input', () => {
    expect(validateSnapshot(null).ok).toBe(false);
    expect(validateSnapshot('x').ok).toBe(false);
  });

  it('accepts structured research records (headline/date/source/url)', () => {
    const s = initialSnapshot();
    s.projects.push({ id: 'p1', name: 'Alpha' });
    s.research.push({
      id: 'r1',
      projectId: 'p1',
      kind: 'news',
      headline: 'Google reports unauthorized access',
      date: '2026-12-30',
      source: 'reuters.com',
      url: 'https://www.reuters.com/example',
      title: '[2026-12-30] Google reports unauthorized access',
    });
    expect(validateSnapshot(s)).toEqual({ ok: true });
  });

  it('still accepts a legacy research record with only a title', () => {
    const s = initialSnapshot();
    s.projects.push({ id: 'p1', name: 'Alpha' });
    s.research.push({ id: 'r1', projectId: 'p1', title: '[2026-12-30] Legacy item' });
    expect(validateSnapshot(s)).toEqual({ ok: true });
  });
});

describe('newsItems (schema v3)', () => {
  function newsSnapshot(item) {
    const s = initialSnapshot();
    s.projects.push({ id: 'p1', name: 'Alpha' });
    s.newsItems.push(item);
    return s;
  }

  it('initialSnapshot contains an empty newsItems array', () => {
    expect(Array.isArray(initialSnapshot().newsItems)).toBe(true);
    expect(initialSnapshot().newsItems).toHaveLength(0);
  });

  it('rejects a news item without projectId', () => {
    const s = newsSnapshot({ id: 'n1', projectId: '', title: 'X', verificationState: 'DEMO_DATA' });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('rejects a news item without a title', () => {
    const s = newsSnapshot({ id: 'n1', projectId: 'p1', title: '   ', verificationState: 'DEMO_DATA' });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('rejects a news item with an unknown verificationState', () => {
    const s = newsSnapshot({ id: 'n1', projectId: 'p1', title: 'X', verificationState: 'NOPE' });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('rejects VERIFIED news without evidenceRef', () => {
    const s = newsSnapshot({ id: 'n1', projectId: 'p1', title: 'X', verificationState: 'VERIFIED', evidenceRef: '' });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('accepts VERIFIED news with an evidenceRef', () => {
    const s = newsSnapshot({
      id: 'n1', projectId: 'p1', title: 'X', verificationState: 'VERIFIED', evidenceRef: 'https://example.com/a',
    });
    expect(validateSnapshot(s)).toEqual({ ok: true });
  });

  it('accepts a DEMO_DATA news item with an empty evidenceRef', () => {
    const s = newsSnapshot({
      id: 'n1', projectId: 'p1', title: 'X', verificationState: 'DEMO_DATA', evidenceRef: '',
    });
    expect(validateSnapshot(s)).toEqual({ ok: true });
  });

  it('rejects a javascript: url', () => {
    const s = newsSnapshot({
      id: 'n1', projectId: 'p1', title: 'X', verificationState: 'DEMO_DATA',
      url: 'javascript:alert(1)',
    });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('rejects a malformed url', () => {
    const s = newsSnapshot({
      id: 'n1', projectId: 'p1', title: 'X', verificationState: 'DEMO_DATA', url: 'not a url',
    });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('rejects a malformed publishedAt', () => {
    const s = newsSnapshot({
      id: 'n1', projectId: 'p1', title: 'X', verificationState: 'DEMO_DATA', publishedAt: 'December 30',
    });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('accepts a valid https url and ISO date', () => {
    const s = newsSnapshot({
      id: 'n1', projectId: 'p1', title: 'X', verificationState: 'DEMO_DATA',
      url: 'https://www.reuters.com/business/x', publishedAt: '2026-12-30',
    });
    expect(validateSnapshot(s)).toEqual({ ok: true });
  });
});

describe('filterByProject (F-UI-1)', () => {
  const items = [
    { id: 'a', projectId: 'p1' },
    { id: 'b', projectId: 'p2' },
    { id: 'c', projectId: 'p1' },
  ];

  it('returns only the records of the active project', () => {
    expect(filterByProject(items, 'p1').map((x) => x.id)).toEqual(['a', 'c']);
    expect(filterByProject(items, 'p2').map((x) => x.id)).toEqual(['b']);
  });

  it('returns an empty array when no project is active', () => {
    expect(filterByProject(items, null)).toEqual([]);
    expect(filterByProject(items, '')).toEqual([]);
  });

  it('returns an empty array for a non-array input', () => {
    expect(filterByProject(undefined, 'p1')).toEqual([]);
  });
});

describe('prepareImport (importJson pipeline, AUD-12-04)', () => {
  const legacy = {
    id: 'r1', projectId: 'p1', kind: 'news', headline: 'H', date: '2026-12-30',
    source: 'reuters.com', url: 'https://www.reuters.com/a',
  };
  const v2 = {
    schemaVersion: 2,
    projects: [{ id: 'p1', name: 'Alpha' }],
    activeProjectId: 'p1',
    evidence: [], tasks: [],
    research: [legacy],
    verificationLogs: [],
    settings: { language: 'en', theme: 'light' },
  };

  it('rejects malformed JSON', () => {
    const r = prepareImport('{bad');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Invalid JSON: import rejected.');
  });

  it('rejects an invalid snapshot with the validator reason', () => {
    const r = prepareImport(JSON.stringify({ schemaVersion: 2, projects: [] }));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/^Invalid snapshot: /);
  });

  it('migrates a v2 file with legacy news in one step', () => {
    const r = prepareImport(JSON.stringify(v2));
    expect(r.ok).toBe(true);
    expect(r.state.schemaVersion).toBe(3);
    expect(r.state.newsItems).toHaveLength(1);
    expect(r.state.research).toHaveLength(1);
    expect(r.state.newsItems[0].verificationState).toBe('DEMO_DATA');
    expect(r.state.newsItems[0].evidenceRef).toBe('');
  });

  it('accepts a v3 file and leaves it unchanged when there is nothing to migrate', () => {
    const v3 = { ...v2, schemaVersion: 3, newsItems: [], research: [] };
    const r = prepareImport(JSON.stringify(v3));
    expect(r.ok).toBe(true);
    expect(r.state.newsItems).toHaveLength(0);
  });
});

describe('isValidPublishedAt', () => {
  it('accepts real calendar dates', () => {
    expect(isValidPublishedAt('2026-12-30')).toBe(true);
    expect(isValidPublishedAt('2026-12')).toBe(true);
    expect(isValidPublishedAt('2024-02-29')).toBe(true); // leap year
  });

  it('rejects impossible dates that still match the YYYY-MM(-DD) shape', () => {
    expect(isValidPublishedAt('2026-99')).toBe(false);
    expect(isValidPublishedAt('2026-02-31')).toBe(false);
    expect(isValidPublishedAt('2026-13-40')).toBe(false);
    expect(isValidPublishedAt('2026-02-29')).toBe(false); // 2026 is not a leap year
    expect(isValidPublishedAt('2026-00-10')).toBe(false);
  });

  it('rejects malformed or non-string input', () => {
    expect(isValidPublishedAt('December 30')).toBe(false);
    expect(isValidPublishedAt('')).toBe(false);
    expect(isValidPublishedAt(null)).toBe(false);
    expect(isValidPublishedAt(20261230)).toBe(false);
  });
});

describe('migrateLegacyNews (research -> newsItems)', () => {
  const legacy = (id, extra = {}) => ({
    id,
    projectId: 'p1',
    title: '[2026-12-30] Legacy headline',
    kind: 'news',
    headline: 'Legacy headline',
    date: '2026-12-30',
    source: 'reuters.com',
    url: `https://www.reuters.com/${id}`,
    content: '',
    ...extra,
  });

  function stateWithResearch(items) {
    const s = initialSnapshot();
    s.projects.push({ id: 'p1', name: 'Alpha' });
    s.research.push(...items);
    return s;
  }

  it('lifts qualified news records into newsItems', () => {
    const s = migrateLegacyNews(stateWithResearch([legacy('n1'), legacy('n2')]));
    expect(s.newsItems).toHaveLength(2);
    expect(s.newsItems[0]).toMatchObject({
      id: 'n1', projectId: 'p1', title: 'Legacy headline', source: 'reuters.com',
      publishedAt: '2026-12-30', url: 'https://www.reuters.com/n1',
      category: 'AI', verificationState: 'DEMO_DATA', evidenceRef: '',
    });
  });

  it('keeps the original research records untouched', () => {
    const s = migrateLegacyNews(stateWithResearch([legacy('n1')]));
    expect(s.research).toHaveLength(1);
    expect(s.research[0].id).toBe('n1');
  });

  it('is idempotent (a second run adds nothing)', () => {
    const once = migrateLegacyNews(stateWithResearch([legacy('n1'), legacy('n2')]));
    const twice = migrateLegacyNews(once);
    expect(twice.newsItems).toHaveLength(2);
    expect(twice).toBe(once);
  });

  it('skips records that are not structured news', () => {
    const plain = { id: 'r1', projectId: 'p1', title: 'plain note' };
    const s = migrateLegacyNews(stateWithResearch([legacy('n1'), plain]));
    expect(s.newsItems).toHaveLength(1);
    expect(s.newsItems[0].id).toBe('n1');
  });

  it('skips records with a non-http(s) or missing url', () => {
    const bad = legacy('n2', { url: 'javascript:alert(1)' });
    const s = migrateLegacyNews(stateWithResearch([bad]));
    expect(s.newsItems).toHaveLength(0);
  });

  it('does not duplicate a record already present in newsItems', () => {
    const base = stateWithResearch([legacy('n1')]);
    base.newsItems.push({
      id: 'n1', projectId: 'p1', title: 'already there',
      verificationState: 'DEMO_DATA', evidenceRef: '',
    });
    const s = migrateLegacyNews(base);
    expect(s.newsItems).toHaveLength(1);
    expect(s.newsItems[0].title).toBe('already there');
  });

  it('returns the same object when there is nothing to migrate', () => {
    const s = stateWithResearch([]);
    expect(migrateLegacyNews(s)).toBe(s);
  });

  it('derives a deterministic id when a record has none (idempotent, P2)', () => {
    const noId = legacy('x');
    delete noId.id;
    const once = migrateLegacyNews(stateWithResearch([noId]));
    expect(once.newsItems).toHaveLength(1);
    expect(once.newsItems[0].id).toMatch(/^news-auto-/);

    const twice = migrateLegacyNews(once);
    expect(twice).toBe(once);
    expect(twice.newsItems).toHaveLength(1);
    expect(twice.newsItems[0].id).toBe(once.newsItems[0].id);
  });

  it('deduplicates by content when the ids differ (AUD-12-02)', () => {
    const a = legacy('n1');
    const b = { ...a, id: 'n2' }; // same headline + url + project, different id
    const s = migrateLegacyNews(stateWithResearch([a, b]));
    expect(s.newsItems).toHaveLength(1);
  });

  it('treats a numeric id and its string form as the same record (AUD-12-05)', () => {
    const base = stateWithResearch([legacy('NOT-USED')]);
    base.research[0].id = 123;
    base.newsItems.push({
      id: '123', projectId: 'p1', title: 'already there',
      verificationState: 'DEMO_DATA', evidenceRef: '',
    });
    const s = migrateLegacyNews(base);
    expect(s.newsItems).toHaveLength(1);
    expect(s.newsItems[0].title).toBe('already there');
  });

  it('produces a longer, dual-hash id for records without an id (AUD-12-03)', () => {
    const noId = legacy('x');
    delete noId.id;
    const once = migrateLegacyNews(stateWithResearch([noId]));
    expect(once.newsItems[0].id).toMatch(/^news-auto-[0-9a-z]+-[0-9a-z]+$/);
  });

  it('drops an impossible publishedAt during migration', () => {
    const s = migrateLegacyNews(stateWithResearch([legacy('n1', { date: '2026-02-31' })]));
    expect(s.newsItems).toHaveLength(1);
    expect(s.newsItems[0].publishedAt).toBe('');
  });

  it('validateSnapshot rejects an impossible publishedAt on a news item', () => {
    const s = initialSnapshot();
    s.projects.push({ id: 'p1', name: 'Alpha' });
    s.newsItems.push({
      id: 'n1', projectId: 'p1', title: 'X', verificationState: 'DEMO_DATA', publishedAt: '2026-99',
    });
    expect(validateSnapshot(s).ok).toBe(false);
  });

  it('migrates a v2 snapshot the way the import path does (P1)', () => {
    const v2 = {
      schemaVersion: 2,
      projects: [{ id: 'p1', name: 'Alpha' }],
      activeProjectId: 'p1',
      evidence: [], tasks: [],
      research: [legacy('n1'), legacy('n2')],
      verificationLogs: [],
      settings: { language: 'en', theme: 'light' },
    };
    const imported = migrateLegacyNews(migrateSnapshot(v2));
    expect(imported.schemaVersion).toBe(3);
    expect(imported.newsItems).toHaveLength(2);
    expect(validateSnapshot(imported)).toEqual({ ok: true });
  });
});

describe('migrateSnapshot (v2 -> v3)', () => {
  it('adds newsItems to a v2 snapshot', () => {
    const v2 = { schemaVersion: 2, projects: [], activeProjectId: null, evidence: [], tasks: [], research: [], verificationLogs: [], settings: { language: 'en', theme: 'light' } };
    const migrated = migrateSnapshot(v2);
    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.newsItems).toEqual([]);
    expect(validateSnapshot(migrated)).toEqual({ ok: true });
  });

  it('leaves a v3 snapshot untouched', () => {
    const v3 = initialSnapshot();
    expect(migrateSnapshot(v3)).toBe(v3);
  });

  it('does not rescue an incomplete v2 snapshot', () => {
    // a v2 snapshot that is missing collections stays invalid after migration
    const incomplete = { schemaVersion: 2, projects: [], settings: { language: 'en' } };
    const migrated = migrateSnapshot(incomplete);
    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.newsItems).toEqual([]);
    expect(validateSnapshot(migrated).ok).toBe(false);
  });

  it('keeps legacy research news out of newsItems (no automatic conversion)', () => {
    const v2 = {
      schemaVersion: 2, projects: [{ id: 'p1', name: 'Alpha' }], activeProjectId: 'p1',
      evidence: [], tasks: [],
      research: [{ id: 'r1', projectId: 'p1', title: '[2026-12-30] Google…', headline: 'Google…', date: '2026-12-30', source: 'reuters.com', url: 'https://www.reuters.com/x' }],
      verificationLogs: [], settings: { language: 'en', theme: 'light' },
    };
    const migrated = migrateSnapshot(v2);
    expect(migrated.research).toHaveLength(1);
    expect(migrated.newsItems).toEqual([]);
    expect(validateSnapshot(migrated)).toEqual({ ok: true });
  });
});

describe('appendVerificationLog', () => {
  it('appends an immutable log entry with id and timestamp', () => {
    const before = initialSnapshot();
    const after = appendVerificationLog(before, 'e1', 'PENDING_VERIFICATION', 'VERIFIED', 'checked');
    expect(before.verificationLogs).toHaveLength(0);
    expect(after.verificationLogs).toHaveLength(1);
    const entry = after.verificationLogs[0];
    expect(entry.evidenceId).toBe('e1');
    expect(entry.from).toBe('PENDING_VERIFICATION');
    expect(entry.to).toBe('VERIFIED');
    expect(entry.reason).toBe('checked');
    expect(typeof entry.id).toBe('string');
    expect(typeof entry.timestamp).toBe('number');
    expect(entry.actor).toBe('local');
  });

  it('records an explicit actor when one is given (F-LOG-1)', () => {
    const after = appendVerificationLog(initialSnapshot(), 'e1', 'PENDING_VERIFICATION', 'VERIFIED', 'checked', 'ui');
    expect(after.verificationLogs[0].actor).toBe('ui');
  });
});

describe('validateSnapshot null/type guards (C-1)', () => {
  function snap() {
    const s = initialSnapshot();
    s.projects.push({ id: 'p1', name: 'Alpha' });
    return s;
  }

  it('rejects null inside evidence instead of throwing', () => {
    const s = snap();
    s.evidence.push(null);
    let out;
    expect(() => { out = validateSnapshot(s); }).not.toThrow();
    expect(out.ok).toBe(false);
    expect(out.reason).toContain('evidence');
  });

  it('rejects null inside newsItems instead of throwing', () => {
    const s = snap();
    s.newsItems.push(null);
    let out;
    expect(() => { out = validateSnapshot(s); }).not.toThrow();
    expect(out.ok).toBe(false);
  });

  it('rejects primitive entries in every checked collection', () => {
    for (const f of ['evidence', 'tasks', 'research', 'newsItems']) {
      const s = snap();
      s[f].push('a string');
      let out;
      expect(() => { out = validateSnapshot(s); }).not.toThrow();
      expect(out.ok).toBe(false);
    }
  });

  it('rejects undefined entries', () => {
    const s = snap();
    s.tasks.push(undefined);
    let out;
    expect(() => { out = validateSnapshot(s); }).not.toThrow();
    expect(out.ok).toBe(false);
  });

  it('rejects a null project record as well', () => {
    const s = snap();
    s.projects.push(null);
    const out = validateSnapshot(s);
    expect(out.ok).toBe(false);
    expect(out.reason).toContain('projects');
  });

  it('prepareImport rejects a snapshot containing null without throwing', () => {
    const bad = {
      schemaVersion: 3, projects: [{ id: 'p1', name: 'A' }], activeProjectId: 'p1',
      evidence: [null], tasks: [], research: [], newsItems: [], verificationLogs: [],
      settings: { language: 'en', theme: 'light' },
    };
    let out;
    expect(() => { out = prepareImport(JSON.stringify(bad)); }).not.toThrow();
    expect(out.ok).toBe(false);
    expect(out.reason).toMatch(/^Invalid snapshot: /);
  });
});

describe('applyTransition (D-01 — single source of truth)', () => {
  function snapshotWithEvidence(evidence) {
    const s = initialSnapshot();
    s.projects.push({ id: 'p1', name: 'Alpha' });
    s.activeProjectId = 'p1';
    s.evidence.push(evidence);
    return s;
  }

  it('rejects an unknown evidence id', () => {
    const s = snapshotWithEvidence({ id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' });
    const r = applyTransition(s, 'nope', 'ASSUMPTION');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('record missing');
  });

  it('rejects VERIFIED without evidenceRef and leaves state + logs untouched', () => {
    const s = snapshotWithEvidence({ id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' });
    const r = applyTransition(s, 'e1', 'VERIFIED');
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('evidenceRef');
    expect(s.evidence[0].state).toBe('PENDING_VERIFICATION');
    expect(s.verificationLogs).toHaveLength(0);
  });

  it('rejects ASSUMPTION -> VERIFIED', () => {
    const s = snapshotWithEvidence({ id: 'e1', projectId: 'p1', title: 'A', state: 'ASSUMPTION', evidenceRef: 'EVD-1' });
    const r = applyTransition(s, 'e1', 'VERIFIED');
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('ASSUMPTION -> VERIFIED');
  });

  it('accepts PENDING -> VERIFIED with a reference, updates state and appends exactly one log', () => {
    const s = snapshotWithEvidence({ id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: 'EVD-1' });
    const r = applyTransition(s, 'e1', 'VERIFIED', 'checked');
    expect(r.ok).toBe(true);
    expect(r.state.evidence[0].state).toBe('VERIFIED');
    expect(r.state.verificationLogs).toHaveLength(1);
    const log = r.state.verificationLogs[0];
    expect(log.evidenceId).toBe('e1');
    expect(log.from).toBe('PENDING_VERIFICATION');
    expect(log.to).toBe('VERIFIED');
    expect(log.reason).toBe('checked');
    expect(typeof log.id).toBe('string');
    expect(typeof log.timestamp).toBe('number');
    expect(log.actor).toBe('local');
  });

  it('propagates the actor through applyTransition', () => {
    const s = snapshotWithEvidence({ id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: 'EVD-1' });
    const r = applyTransition(s, 'e1', 'VERIFIED', 'ui click', 'ui');
    expect(r.ok).toBe(true);
    expect(r.state.verificationLogs[0].actor).toBe('ui');
    expect(r.state.verificationLogs[0].reason).toBe('ui click');
  });
});

describe('IndexedDB persistence (fake-indexeddb)', () => {
  beforeEach(async () => {
    await dropDatabase();
  });

  it('returns null from loadState on a fresh database', async () => {
    expect(await loadState()).toBe(null);
  });

  it('round-trips a snapshot through saveState/loadState', async () => {
    const snapshot = validSnapshot();
    await saveState(snapshot);
    const loaded = await loadState();
    expect(loaded).toEqual(snapshot);
  });

  it('overwrites the previous snapshot at the same key', async () => {
    const first = validSnapshot();
    await saveState(first);
    const second = { ...first, activeProjectId: null };
    await saveState(second);
    const loaded = await loadState();
    expect(loaded.activeProjectId).toBe(null);
    expect(loaded.projects).toHaveLength(1);
  });

  it('loadOrMigrate returns initialSnapshot on a fresh database', async () => {
    const loaded = await loadOrMigrate();
    expect(loaded).toEqual(initialSnapshot());
  });

  it('loadOrMigrate returns a stored valid snapshot unchanged', async () => {
    const snapshot = validSnapshot();
    await saveState(snapshot);
    expect(await loadOrMigrate()).toEqual(snapshot);
  });

  it('loadOrMigrate migrates a stored v2 snapshot end to end (AUD-12-04)', async () => {
    const v2 = {
      schemaVersion: 2,
      projects: [{ id: 'p1', name: 'Alpha' }],
      activeProjectId: 'p1',
      evidence: [], tasks: [],
      research: [
        { id: 'r1', projectId: 'p1', kind: 'news', headline: 'H1', date: '2026-12-30', source: 'reuters.com', url: 'https://www.reuters.com/a' },
        { id: 'r2', projectId: 'p1', kind: 'news', headline: 'H2', date: '2026-12', source: 'apnews.com', url: 'https://apnews.com/b', content: 'body' },
      ],
      verificationLogs: [],
      settings: { language: 'en', theme: 'light' },
    };
    await saveState(v2);

    const loaded = await loadOrMigrate();
    expect(loaded.schemaVersion).toBe(3);
    expect(loaded.newsItems).toHaveLength(2);
    expect(loaded.research).toHaveLength(2);
    expect(loaded.newsItems.every((n) => n.verificationState === 'DEMO_DATA' && n.evidenceRef === '')).toBe(true);
    expect(loaded.newsItems[1].summary).toBe('body');

    // the migrated snapshot is persisted, not only returned
    const stored = await loadState();
    expect(stored.schemaVersion).toBe(3);
    expect(stored.newsItems).toHaveLength(2);

    // a second load does not duplicate anything
    const again = await loadOrMigrate();
    expect(again.newsItems).toHaveLength(2);
  });

  it('loadOrMigrate discards an invalid stored snapshot', async () => {
    const broken = { schemaVersion: 1, projects: 'nope' };
    await saveState(broken);
    const loaded = await loadOrMigrate();
    expect(loaded).toEqual(initialSnapshot());
  });

  it('loadOrMigrate backs up the discarded snapshot (F-DATA-1)', async () => {
    const broken = { schemaVersion: 1, projects: 'nope', marker: 'keep-me' };
    await saveState(broken);
    await loadOrMigrate();
    const backup = await loadRaw(CORRUPT_BACKUP_KEY);
    expect(backup).not.toBe(null);
    expect(backup.snapshot).toEqual(broken);
    expect(backup.reason).toContain('schemaVersion');
    expect(typeof backup.backedUpAt).toBe('number');
  });

  it('loadOrMigrate refuses to reset when the backup write fails (F-DATA-1 failure path)', async () => {
    const broken = { schemaVersion: 1, projects: 'nope' };
    await saveState(broken);

    const realOpen = indexedDB.open.bind(indexedDB);
    let calls = 0;
    const spy = vi.spyOn(indexedDB, 'open').mockImplementation((...args) => {
      calls += 1;
      // call 1 = loadState, call 2 = the backup putRaw → make it fail
      if (calls === 2) {
        const fake = { error: new Error('quota exceeded') };
        setTimeout(() => { if (fake.onerror) fake.onerror(); }, 0);
        return fake;
      }
      return realOpen(...args);
    });

    try {
      await expect(loadOrMigrate()).rejects.toThrow(/refusing to reset/);
      spy.mockRestore();
      // the invalid record must still be in the store — nothing was discarded
      expect(await loadState()).toEqual(broken);
    } finally {
      spy.mockRestore();
    }
  });

  it('loadOrMigrate throws when IndexedDB cannot be read (F-DATA-1b)', async () => {
    const realOpen = indexedDB.open.bind(indexedDB);
    const spy = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      const fake = { error: new Error('read blocked') };
      setTimeout(() => { if (fake.onerror) fake.onerror(); }, 0);
      return fake;
    });

    try {
      await expect(loadOrMigrate()).rejects.toThrow(/refusing to reset/);
      spy.mockRestore();
      // a subsequent healthy read must still see whatever was stored before
      expect(await loadState()).toBe(null);
      expect(typeof realOpen).toBe('function');
    } finally {
      spy.mockRestore();
    }
  });
});
