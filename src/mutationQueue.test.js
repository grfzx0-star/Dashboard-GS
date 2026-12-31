import { describe, it, expect } from 'vitest';
import { createMutationQueue } from './mutationQueue.js';
import { writeBlockedReason } from './workspaceGuards.js';

/** A tiny in-memory stand-in for "snapshot + saveState". */
function makeStore(initial) {
  let persisted = initial;
  let saves = 0;

  const enqueue = createMutationQueue();

  const mutate = (updater) => enqueue(async () => {
    const next = updater(persisted);
    if (!next) return false;
    await Promise.resolve();          // simulate the async IndexedDB write
    persisted = next;                 // only after the "write" succeeded
    saves += 1;
    return true;
  });

  return { mutate, get: () => persisted, saves: () => saves };
}

describe('Phase 0 — hydration lock', () => {
  it('blocks writes while hydrating', () => {
    expect(writeBlockedReason({ status: 'hydrating', loadFailed: false }))
      .toMatch(/still loading/i);
  });

  it('blocks writes when the load failed', () => {
    expect(writeBlockedReason({ status: 'ready', loadFailed: true }))
      .toMatch(/unreadable/i);
  });

  it('refuses writes after a failed load (status: error)', () => {
    expect(writeBlockedReason({ status: 'error', loadFailed: true })).toMatch(/Loading the workspace failed/i);
    expect(writeBlockedReason({ status: 'error', loadFailed: false })).toMatch(/Loading the workspace failed/i);
  });

  it('allows writes once the workspace is ready', () => {
    expect(writeBlockedReason({ status: 'ready', loadFailed: false })).toBeNull();
  });
});

describe('Phase 0 — serialised mutations', () => {
  it('runs tasks in the order they were queued', async () => {
    const enqueue = createMutationQueue();
    const order = [];
    const slow = () => new Promise((r) => setTimeout(() => { order.push('slow'); r(); }, 20));
    await Promise.all([
      enqueue(async () => { await slow(); }),
      enqueue(async () => { order.push('second'); }),
      enqueue(async () => { order.push('third'); }),
    ]);
    expect(order).toEqual(['slow', 'second', 'third']);
  });

  it('a rejected task does not stall the queue (no deadlock)', async () => {
    const enqueue = createMutationQueue();
    const done = [];
    await enqueue(async () => { throw new Error('boom'); }).catch(() => 'caught');
    await enqueue(async () => { done.push('after-error'); });
    expect(done).toEqual(['after-error']);
  });

  it('a task that throws synchronously also does not stall the queue', async () => {
    const enqueue = createMutationQueue();
    const done = [];
    await enqueue(() => { throw new Error('sync boom'); }).catch(() => {});
    await enqueue(async () => { done.push('after-sync-error'); });
    expect(done).toEqual(['after-sync-error']);
  });

  it('an updater returning a falsy value aborts without touching the snapshot', async () => {
    const store = makeStore({ items: [] });
    expect(await store.mutate(() => null)).toBe(false);
    expect(store.get().items).toEqual([]);
    expect(store.saves()).toBe(0);
  });

  it('zero lost updates: 12 concurrent mutations all land', async () => {
    const store = makeStore({ items: [] });
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        store.mutate((s) => ({ items: [...s.items, i] })),
      ),
    );
    expect(results.every(Boolean)).toBe(true);
    expect(store.get().items).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(store.saves()).toBe(12);
  });

  it('shows the lost-update the queue prevents: a stale snapshot would drop writes', async () => {
    // Same 12 updates, but every caller captured the SAME initial snapshot.
    const stale = { items: [] };
    let final;
    for (let i = 0; i < 12; i++) {
      final = { items: [...stale.items, i] };   // always read from `stale`
    }
    expect(final.items).toHaveLength(1);        // only the last write survives
  });

  it('a failed write leaves the previous snapshot in place', async () => {
    let persisted = { items: [] };
    const enqueue = createMutationQueue();
    const mutate = (updater) => enqueue(async () => {
      const next = updater(persisted);
      await Promise.resolve();
      if (next.fail) throw new Error('IndexedDB quota');
      persisted = next;
      return true;
    });

    await mutate((s) => ({ items: [...s.items, 'a'] }));
    await mutate(() => ({ fail: true })).catch(() => {});
    await mutate((s) => ({ items: [...s.items, 'b'] }));

    expect(persisted.items).toEqual(['a', 'b']);
  });
});
