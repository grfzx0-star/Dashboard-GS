import { describe, it, expect, vi } from 'vitest';
import {
  MAX_IMPORT_BYTES,
  IMPORT_TOO_LARGE,
  IMPORT_READ_ERROR,
  IMPORT_SIZE_UNKNOWN,
  checkImportSize,
  summarizeImport,
  stageImportResult,
  applyStagedImport,
  bindStagingFileReader,
} from './importHandler.js';

const validState = {
  schemaVersion: 3,
  projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
  activeProjectId: 'p1',
  evidence: [
    { id: 'e1', projectId: 'p1', title: 'A', state: 'VERIFIED', evidenceRef: 'ref' },
    { id: 'e2', projectId: 'p1', title: 'B', state: 'DEMO_DATA', evidenceRef: '' },
  ],
  tasks: [{ id: 't1', projectId: 'p1', title: 'T', done: false }],
  research: [{ id: 'r1', projectId: 'p1', title: 'R' }],
  newsItems: [{ id: 'n1', projectId: 'p1', title: 'N', verificationState: 'DEMO_DATA' }],
  verificationLogs: [],
  settings: { language: 'en' },
};

describe('Phase 0 — import size guard', () => {
  it('refuses a file larger than 5 MB before reading it', () => {
    expect(checkImportSize({ size: MAX_IMPORT_BYTES + 1 })).toBe(IMPORT_TOO_LARGE);
  });

  it('accepts a file of exactly 5 MB', () => {
    expect(checkImportSize({ size: MAX_IMPORT_BYTES })).toBeNull();
  });

  it('accepts a small file', () => {
    expect(checkImportSize({ size: 10 })).toBeNull();
  });

  it('refuses a file whose size cannot be read (fail closed)', () => {
    expect(checkImportSize({})).toBe(IMPORT_SIZE_UNKNOWN);
    expect(checkImportSize(null)).toBe(IMPORT_SIZE_UNKNOWN);
    expect(checkImportSize({ size: 'big' })).toBe(IMPORT_SIZE_UNKNOWN);
    expect(checkImportSize({ size: NaN })).toBe(IMPORT_SIZE_UNKNOWN);
    expect(checkImportSize({ size: -1 })).toBe(IMPORT_SIZE_UNKNOWN);
  });

  it('the limit is 5 * 1024 * 1024 bytes', () => {
    expect(MAX_IMPORT_BYTES).toBe(5242880);
  });
});

describe('Phase 0 — import staging', () => {
  it('summarizes what an import would replace', () => {
    expect(summarizeImport(validState)).toEqual({
      projects: 1, evidence: 2, tasks: 1, research: 1, newsItems: 1, verificationLogs: 0,
    });
  });

  it('summarizeImport survives a partial or empty state', () => {
    expect(summarizeImport({})).toEqual({
      projects: 0, evidence: 0, tasks: 0, research: 0, newsItems: 0, verificationLogs: 0,
    });
    expect(summarizeImport(null).projects).toBe(0);
  });

  it('stageImportResult hands the snapshot over without committing it', () => {
    const onStaged = vi.fn();
    const setError = vi.fn();
    const ok = stageImportResult({ ok: true, state: validState }, { onStaged, setError });
    expect(ok).toBe(true);
    expect(onStaged).toHaveBeenCalledWith(validState);
    expect(setError).not.toHaveBeenCalled();
  });

  it('stageImportResult rejects an invalid import with the reason', () => {
    const onStaged = vi.fn();
    const setError = vi.fn();
    const ok = stageImportResult({ ok: false, reason: 'Invalid JSON: import rejected.' }, { onStaged, setError });
    expect(ok).toBe(false);
    expect(onStaged).not.toHaveBeenCalled();
    expect(setError).toHaveBeenCalledWith('Invalid JSON: import rejected.');
  });

  it('bindStagingFileReader stages on load and reports a read error', () => {
    const onStaged = vi.fn();
    const setError = vi.fn();
    const reader = bindStagingFileReader({}, { onStaged, setError });

    reader.result = JSON.stringify(validState);
    reader.onload();
    expect(onStaged).toHaveBeenCalledTimes(1);
    expect(onStaged.mock.calls[0][0].projects).toHaveLength(1);

    reader.onerror();
    expect(setError).toHaveBeenCalledWith(IMPORT_READ_ERROR);
  });
});

describe('Phase 0 — the staged import is applied only after confirmation', () => {
  it('awaits the commit and reports success only when it resolves true', async () => {
    let resolveCommit;
    const commit = vi.fn(() => new Promise((r) => { resolveCommit = r; }));
    const setError = vi.fn();

    const pending = applyStagedImport(validState, { commit, setError });
    expect(commit).toHaveBeenCalledWith(validState);

    resolveCommit(true);
    await expect(pending).resolves.toBe(true);
    expect(setError).not.toHaveBeenCalled();
  });

  it('reports failure when the commit resolves false', async () => {
    const setError = vi.fn();
    await expect(applyStagedImport(validState, { commit: async () => false, setError }))
      .resolves.toBe(false);
  });

  it('reports failure when the commit throws', async () => {
    const setError = vi.fn();
    const commit = async () => { throw new Error('IndexedDB quota'); };
    await expect(applyStagedImport(validState, { commit, setError })).resolves.toBe(false);
    expect(setError).toHaveBeenCalledWith('Import failed: IndexedDB quota');
  });

  it('does nothing when there is no staged snapshot', async () => {
    const commit = vi.fn();
    await expect(applyStagedImport(null, { commit, setError: vi.fn() })).resolves.toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });
});
