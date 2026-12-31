/**
 * C-2: persistence-first commit.
 *
 * The snapshot is written to IndexedDB BEFORE it becomes the in-memory state.
 * If the write fails the UI keeps the previous (persisted) state and an error is
 * surfaced, so the displayed state can never diverge from what was stored.
 */
export async function commitWithPersistence(next, { saveState, setSnapshot, setError } = {}) {
  try {
    await saveState(next);
    setSnapshot(next);
    setError('');
    return true;
  } catch (err) {
    setError(`Save failed: ${err && err.message ? err.message : err}`);
    return false;
  }
}
