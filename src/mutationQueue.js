/**
 * Phase 0 — serialised mutations.
 *
 * Every workspace write runs through this queue. A task starts only after the
 * previous one settled, so a mutation always reads the snapshot produced by the
 * one before it. Without it, two handlers that both captured the same stale
 * snapshot would write it back in turn and one update would be lost.
 *
 * A rejected task does not break the chain: the next task still runs.
 */
export function createMutationQueue() {
  let tail = Promise.resolve();

  return function enqueue(task) {
    const run = tail.then(task, task);
    // Keep the chain alive whether the task resolved or rejected.
    tail = run.then(() => undefined, () => undefined);
    return run;
  };
}
