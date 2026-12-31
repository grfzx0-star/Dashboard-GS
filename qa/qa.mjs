// Dashboard-GS PWA — zero-dependency data-layer QA
// Run:  node qa/qa.mjs   (from E:\Dashboard-GS\Dashboard-GS\pwa)
// Tests only the PURE logic in src/db.js, src/csv.js, src/i18n.js.
// No npm install, no build, no UI. IndexedDB runtime path is NOT exercised here.

import assert from 'node:assert/strict';
import {
  DB_NAME, DB_VERSION, STORE, KEY, SCHEMA_VERSION,
  VERIFICATION_STATES, VALID_TRANSITIONS,
  canTransition, validateTransition, initialSnapshot, validateSnapshot,
} from '../src/db.js';
import { escapeCSV, rowsToCSV } from '../src/csv.js';
import { translations, createT } from '../src/i18n.js';

let pass = 0, fail = 0;
const results = [];

function check(name, fn) {
  try {
    fn();
    pass++;
    results.push(`PASS  ${name}`);
  } catch (err) {
    fail++;
    results.push(`FAIL  ${name}\n        ${err.message.split('\n')[0]}`);
  }
}

/* ---------- db.js constants ---------- */
check('schema constants are coherent (v2 everywhere)', () => {
  assert.equal(DB_VERSION, 2);
  assert.equal(SCHEMA_VERSION, 3);
  assert.equal(DB_NAME, 'DashboardGS_DIMA_DB');
  assert.equal(STORE, 'workspace_state');
  assert.equal(KEY, 'primary_snapshot');
});

check('VERIFICATION_STATES has exactly 4 states', () => {
  assert.deepEqual(VERIFICATION_STATES, [
    'VERIFIED', 'PENDING_VERIFICATION', 'ASSUMPTION', 'DEMO_DATA',
  ]);
});

check('VERIFIED is terminal (no outgoing transitions)', () => {
  assert.deepEqual(VALID_TRANSITIONS.VERIFIED, []);
});

/* ---------- canTransition ---------- */
check('canTransition allows PENDING_VERIFICATION -> VERIFIED', () => {
  assert.equal(canTransition('PENDING_VERIFICATION', 'VERIFIED'), true);
});
check('canTransition rejects ASSUMPTION -> VERIFIED (must pass through PENDING)', () => {
  assert.equal(canTransition('ASSUMPTION', 'VERIFIED'), false);
});
check('canTransition rejects DEMO_DATA -> VERIFIED directly', () => {
  assert.equal(canTransition('DEMO_DATA', 'VERIFIED'), false);
});
check('canTransition rejects unknown state and self-transition', () => {
  assert.equal(canTransition('BOGUS', 'VERIFIED'), false);
  assert.equal(canTransition('PENDING_VERIFICATION', 'BOGUS'), false);
  assert.equal(canTransition('PENDING_VERIFICATION', 'PENDING_VERIFICATION'), false);
});

/* ---------- validateTransition ---------- */
check('validateTransition fails on missing record', () => {
  const r = validateTransition(null, 'VERIFIED');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'record missing');
});
check('validateTransition requires non-empty evidenceRef for VERIFIED', () => {
  const noRef = validateTransition({ state: 'PENDING_VERIFICATION' }, 'VERIFIED');
  assert.equal(noRef.ok, false);
  assert.match(noRef.reason, /evidenceRef/);

  const blank = validateTransition(
    { state: 'PENDING_VERIFICATION', evidenceRef: '   ' }, 'VERIFIED');
  assert.equal(blank.ok, false);

  const good = validateTransition(
    { state: 'PENDING_VERIFICATION', evidenceRef: 'EVD-0001' }, 'VERIFIED');
  assert.equal(good.ok, true);
});

/* ---------- initialSnapshot / validateSnapshot ---------- */
check('initialSnapshot passes its own validator', () => {
  const s = initialSnapshot();
  assert.equal(s.schemaVersion, 3);
  assert.deepEqual(validateSnapshot(s), { ok: true });
});
check('validateSnapshot rejects wrong schemaVersion', () => {
  const s = initialSnapshot();
  s.schemaVersion = 1;
  assert.equal(validateSnapshot(s).ok, false);
});
check('validateSnapshot rejects non-array collection', () => {
  const s = initialSnapshot();
  s.tasks = {};
  assert.equal(validateSnapshot(s).ok, false);
});
check('validateSnapshot rejects invalid language', () => {
  const s = initialSnapshot();
  s.settings.language = 'fr';
  assert.equal(validateSnapshot(s).ok, false);
});
check('validateSnapshot rejects record without projectId', () => {
  const s = initialSnapshot();
  s.tasks.push({ id: 't1', projectId: '' });
  assert.equal(validateSnapshot(s).ok, false);
});
check('validateSnapshot rejects evidence with unknown state', () => {
  const s = initialSnapshot();
  s.evidence.push({ id: 'e1', projectId: 'p1', state: 'MAYBE' });
  assert.equal(validateSnapshot(s).ok, false);
});
check('validateSnapshot accepts a fully populated valid snapshot', () => {
  const s = initialSnapshot();
  s.projects.push({ id: 'p1' });
  s.activeProjectId = 'p1';
  s.evidence.push({ id: 'e1', projectId: 'p1', state: 'VERIFIED', evidenceRef: 'EVD-1' });
  s.tasks.push({ id: 't1', projectId: 'p1' });
  s.research.push({ id: 'r1', projectId: 'p1' });
  assert.deepEqual(validateSnapshot(s), { ok: true });
});
check('validateSnapshot rejects null/garbage input', () => {
  assert.equal(validateSnapshot(null).ok, false);
  assert.equal(validateSnapshot('x').ok, false);
});

/* ---------- csv.js ---------- */
check('escapeCSV neutralises formula injection', () => {
  for (const bad of ['=SUM(A1)', '+1+1', '-2', '@import', '  =cmd|calc']) {
    const out = escapeCSV(bad);
    assert.ok(out.startsWith("'") || out.startsWith("\"'"),
      `not neutralised: ${bad} -> ${out}`);
  }
});
check('escapeCSV quotes values containing comma, quote, newline', () => {
  assert.equal(escapeCSV('a,b'), '"a,b"');
  assert.equal(escapeCSV('he said "hi"'), '"he said ""hi"""');
  assert.equal(escapeCSV('l1\nl2'), '"l1\nl2"');
});
check('escapeCSV handles null/undefined/number', () => {
  assert.equal(escapeCSV(null), '');
  assert.equal(escapeCSV(undefined), '');
  assert.equal(escapeCSV(42), '42');
});
check('rowsToCSV joins rows with commas and lines with \\n', () => {
  const out = rowsToCSV([['id', 'name'], ['1', 'a,b']]);
  assert.equal(out, 'id,name\n1,"a,b"');
});

/* ---------- i18n.js ---------- */
check('translations cover en/de/ar with the same key set', () => {
  const en = Object.keys(translations.en).sort();
  assert.deepEqual(Object.keys(translations.de).sort(), en);
  assert.deepEqual(Object.keys(translations.ar).sort(), en);
});
check('createT resolves a key in each language', () => {
  assert.equal(createT('en')('save'), 'Save');
  assert.equal(createT('de')('save'), 'Speichern');
  assert.equal(createT('ar')('save'), 'حفظ');
});
check('createT falls back to English then to the key', () => {
  assert.equal(createT('fr')('save'), 'Save');
  assert.equal(createT('en')('__nope__'), '__nope__');
});
check('every VERIFICATION_STATES entry has a UI label in en', () => {
  for (const st of VERIFICATION_STATES) {
    assert.ok(translations.en[st], `missing en label for ${st}`);
  }
});
check('projectIsolationNote present in all 3 languages (governance text)', () => {
  for (const l of ['en', 'de', 'ar']) {
    assert.ok(translations[l].projectIsolationNote);
  }
});

/* ---------- report ---------- */
console.log('\n===== Dashboard-GS PWA — data layer QA =====\n');
for (const line of results) console.log(line);
console.log(`\n----- ${pass} passed, ${fail} failed (${pass + fail} checks) -----`);
console.log('NOT covered: src/main.jsx, src/App.jsx, src/test-setup.js (files absent)');
console.log('NOT covered: IndexedDB open/load/save runtime (needs fake-indexeddb + npm install)\n');
process.exit(fail === 0 ? 0 : 1);
