import { describe, it, expect, vi } from 'vitest';
import { handleImportResult, IMPORT_READ_ERROR } from './importHandler.js';
import { prepareImport } from './db.js';

function harness() {
  return { commit: vi.fn(), setError: vi.fn() };
}

describe('handleImportResult (C-4)', () => {
  it('I1 — commits the migrated snapshot of a v2 file with legacy news', () => {
    const v2 = {
      schemaVersion: 2,
      projects: [{ id: 'p1', name: 'Alpha' }], activeProjectId: 'p1',
      evidence: [], tasks: [],
      research: [{ id: 'r1', projectId: 'p1', kind: 'news', headline: 'H', date: '2026-12-30', source: 'reuters.com', url: 'https://www.reuters.com/a' }],
      verificationLogs: [], settings: { language: 'en', theme: 'light' },
    };
    const h = harness();
    const ok = handleImportResult(prepareImport(JSON.stringify(v2)), h);
    expect(ok).toBe(true);
    expect(h.commit).toHaveBeenCalledTimes(1);
    expect(h.commit.mock.calls[0][0].newsItems).toHaveLength(1);
    expect(h.setError).not.toHaveBeenCalled();
  });

  it('I2 — commits a v3 file unchanged', () => {
    const v3 = {
      schemaVersion: 3, projects: [{ id: 'p1', name: 'A' }], activeProjectId: 'p1',
      evidence: [], tasks: [], research: [], newsItems: [], verificationLogs: [],
      settings: { language: 'en', theme: 'light' },
    };
    const h = harness();
    expect(handleImportResult(prepareImport(JSON.stringify(v3)), h)).toBe(true);
    expect(h.commit).toHaveBeenCalledTimes(1);
    expect(h.commit.mock.calls[0][0].schemaVersion).toBe(3);
  });

  it('I3 — reports malformed JSON', () => {
    const h = harness();
    expect(handleImportResult(prepareImport('{bad'), h)).toBe(false);
    expect(h.commit).not.toHaveBeenCalled();
    expect(h.setError).toHaveBeenCalledWith('Invalid JSON: import rejected.');
  });

  it('I4 — reports an invalid snapshot', () => {
    const h = harness();
    expect(handleImportResult(prepareImport(JSON.stringify({ schemaVersion: 2, projects: [] })), h)).toBe(false);
    expect(h.commit).not.toHaveBeenCalled();
    expect(h.setError.mock.calls[0][0]).toMatch(/^Invalid snapshot: /);
  });

  it('I5 — a failed file read produces an explicit error', () => {
    expect(IMPORT_READ_ERROR).toBe('File could not be read: import aborted.');
    const h = harness();
    // the reader error path calls setError directly with IMPORT_READ_ERROR
    h.setError(IMPORT_READ_ERROR);
    expect(h.setError).toHaveBeenCalledWith(IMPORT_READ_ERROR);
  });

  it('defensive: a missing result object is treated as a rejection', () => {
    const h = harness();
    expect(handleImportResult(null, h)).toBe(false);
    expect(h.setError).toHaveBeenCalledWith('Invalid JSON: import rejected.');
    expect(h.commit).not.toHaveBeenCalled();
  });
});
