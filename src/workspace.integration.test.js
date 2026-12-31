import { describe, it, expect, beforeEach } from 'vitest';
import { saveState, loadOrMigrate, DB_NAME, CORRUPT_BACKUP_KEY, loadRaw } from './db.js';
import { createMutationQueue } from './mutationQueue.js';
import { writeBlockedReason } from './workspaceGuards.js';

/** Wipes the fake IndexedDB database so each test starts from an empty workspace. */
async function resetDb() {
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

describe('Phase 0 — integration with a real IndexedDB (fake-indexeddb)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('hydrates an empty database with the initial snapshot', async () => {
    const snapshot = await loadOrMigrate();
    expect(snapshot.schemaVersion).toBe(3);
    expect(snapshot.tasks).toEqual([]);
    expect(snapshot.projects).toEqual([]);
  });

  it('zero lost updates through IndexedDB: 12 concurrent mutations all persist', async () => {
    // Phase 1 referential integrity: tasks need a project that exists.
    let latest = await loadOrMigrate();
    latest = { ...latest, projects: [{ id: 'p1', name: 'P', createdAt: 1 }], activeProjectId: 'p1' };
    await saveState(latest);
    const enqueue = createMutationQueue();

    const mutate = (updater) => enqueue(async () => {
      const next = updater(latest);
      await saveState(next);      // real write to IndexedDB
      latest = next;              // only after the write resolved
      return true;
    });

    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        mutate((s) => ({
          ...s,
          tasks: [...s.tasks, { id: `t-${i}`, projectId: 'p1', title: `T${i}`, done: false }],
        })),
      ),
    );

    expect(results.every(Boolean)).toBe(true);

    // Re-read from storage, not from memory: every update must have survived.
    const reloaded = await loadOrMigrate();
    expect(reloaded.tasks).toHaveLength(12);
    expect(reloaded.tasks.map((t) => t.id)).toEqual(
      Array.from({ length: 12 }, (_, i) => `t-${i}`),
    );
  });

  it('a write blocked during hydration never reaches saveState', async () => {
    let saveCalls = 0;
    const spySave = async (state) => { saveCalls += 1; await saveState(state); };

    const enqueue = createMutationQueue();
    const status = 'hydrating';
    const write = (next) => enqueue(async () => {
      const blocked = writeBlockedReason({ status, loadFailed: false });
      if (blocked) return false;
      await spySave(next);
      return true;
    });

    const start = await loadOrMigrate();
    const wrote = await write({ ...start, tasks: [{ id: 'x', projectId: 'p1', title: 'X', done: false }] });

    expect(wrote).toBe(false);
    expect(saveCalls).toBe(0);
    expect((await loadOrMigrate()).tasks).toHaveLength(0);
  });
});

describe('Phase 1 — a legacy snapshot rejected by the new rules is preserved', () => {
  it('backs the record up before resetting, so nothing is lost silently', async () => {
    await resetDb();
    const legacy = {
      schemaVersion: 3,
      projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
      activeProjectId: 'p1',
      evidence: [],
      tasks: [], research: [], newsItems: [],
      verificationLogs: [{
        id: 'log-legacy', evidenceId: 'deleted-evidence',
        from: 'PENDING_VERIFICATION', to: 'VERIFIED', timestamp: 1,
      }],
      settings: { language: 'en' },
    };
    await saveState(legacy);

    const loaded = await loadOrMigrate();
    // the workspace resets (fail-closed) ...
    expect(loaded.verificationLogs).toEqual([]);
    // ... but the rejected record is stored, with the reason
    const backup = await loadRaw(CORRUPT_BACKUP_KEY);
    expect(backup).toBeTruthy();
    expect(backup.reason).toContain('unknown evidenceId');
    expect(backup.snapshot.verificationLogs[0].id).toBe('log-legacy');
  });
});

describe('D8a — a workspace written between #40 and #41 survives the upgrade', () => {
  it('loads without resetting when a stored log carries a legacy flag', async () => {
    await resetDb();
    const stored = {
      schemaVersion: 3,
      projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
      activeProjectId: 'p1',
      evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'VERIFIED', evidenceRef: 'r' }],
      tasks: [{ id: 't1', projectId: 'p1', title: 'T', done: false }],
      research: [], newsItems: [],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'DEMO_DATA', to: 'VERIFIED', timestamp: 1, legacy: true }],
      settings: { language: 'en' },
    };
    await saveState(stored);

    const loaded = await loadOrMigrate();
    // nothing was wiped: the projects, tasks and evidence are still there
    expect(loaded.projects.map((p) => p.id)).toEqual(['p1']);
    expect(loaded.tasks).toHaveLength(1);
    expect(loaded.evidence).toHaveLength(1);
    expect(loaded.verificationLogs).toHaveLength(1);
  });
});
