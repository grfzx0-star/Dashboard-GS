import { describe, it, expect, beforeEach } from 'vitest';
import { saveState, saveStateIfRevision, loadOrMigrate, initialSnapshot, DB_NAME } from './db.js';

async function resetDb() {
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

describe('R-03 — saveStateIfRevision (compare-and-set in one transaction)', () => {
  beforeEach(resetDb);

  it('writes when the expected revision matches and bumps it', async () => {
    const start = await loadOrMigrate();
    const next = { ...start, projects: [{ id: 'p1', name: 'A', createdAt: 1 }] };
    const r = await saveStateIfRevision(next, 0);
    expect(r).toEqual({ ok: true, revision: 1 });
    expect((await loadOrMigrate()).revision).toBe(1);
  });

  it('refuses when another writer already advanced the revision', async () => {
    const start = await loadOrMigrate();
    const first = { ...start, projects: [{ id: 'p1', name: 'A', createdAt: 1 }] };
    expect((await saveStateIfRevision(first, 0)).ok).toBe(true);

    const stale = { ...start, projects: [{ id: 'p2', name: 'B', createdAt: 2 }] };
    const second = await saveStateIfRevision(stale, 0); // still expects 0
    expect(second.ok).toBe(false);
    expect(second.currentRevision).toBe(1);

    // the first write survived
    const stored = await loadOrMigrate();
    expect(stored.projects.map((p) => p.id)).toEqual(['p1']);
  });

  it('two concurrent compare-and-set calls: exactly one wins', async () => {
    const start = await loadOrMigrate();
    const a = { ...start, projects: [{ id: 'a', name: 'A', createdAt: 1 }] };
    const b = { ...start, projects: [{ id: 'b', name: 'B', createdAt: 2 }] };
    const [ra, rb] = await Promise.all([saveStateIfRevision(a, 0), saveStateIfRevision(b, 0)]);
    expect([ra.ok, rb.ok].filter(Boolean)).toHaveLength(1);

    const stored = await loadOrMigrate();
    expect(stored.projects).toHaveLength(1);
  });

  it('a preview staged on a legacy snapshot (no revision) is refused once another write lands', async () => {
    const legacy = { ...initialSnapshot(), projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }], activeProjectId: 'p1' };
    delete legacy.revision;
    await saveState(legacy);                       // old workspace, revision missing

    const baseRevision = 0;                        // what the preview would capture
    // another tab writes
    const other = await saveStateIfRevision({ ...legacy, tasks: [{ id: 'b', projectId: 'p1', title: 'B', done: false }] }, 0);
    expect(other.ok).toBe(true);

    // the staged import still expects 0 -> refused
    const stale = await saveStateIfRevision({ ...legacy, tasks: [] }, baseRevision);
    expect(stale.ok).toBe(false);
    expect((await loadOrMigrate()).tasks.map((t) => t.id)).toEqual(['b']);
  });

  it('legacy snapshots without a revision count as revision 0', async () => {
    const legacy = initialSnapshot();
    delete legacy.revision;
    await saveState(legacy);
    const r = await saveStateIfRevision({ ...legacy, projects: [{ id: 'p1', name: 'A', createdAt: 1 }] }, 0);
    expect(r.ok).toBe(true);
  });
});
