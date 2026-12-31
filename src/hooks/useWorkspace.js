import { useCallback, useEffect, useState } from 'react';
import { initialSnapshot, validateSnapshot, loadOrMigrate, saveState } from '../db.js';
import { commitWithPersistence } from '../persistence.js';

/**
 * Owns the workspace snapshot and everything that reads or writes it.
 *
 * Behaviour is the same as the inline version this replaces:
 * - the snapshot is hydrated from IndexedDB through `loadOrMigrate()`;
 * - a failed load flips `loadFailed` and disables saving, so the stored data is
 *   never overwritten by a fresh default snapshot;
 * - `commit()` validates before persisting and goes through
 *   `commitWithPersistence()`, which saves before updating React state.
 */
export function useWorkspace() {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [status, setStatus] = useState('hydrating');
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    loadOrMigrate()
      .then((loaded) => {
        if (!alive) return;
        setSnapshot(loaded);
        setStatus('ready');
      })
      .catch((err) => {
        if (!alive) return;
        setLoadFailed(true);
        setError(`Load failed: ${err && err.message ? err.message : err}`);
        setStatus('ready');
      });
    return () => { alive = false; };
  }, []);

  const commit = useCallback(async (next) => {
    if (loadFailed) {
      setError('Storage is unreadable — saving is disabled to protect existing data.');
      return false;
    }
    const check = validateSnapshot(next);
    if (!check.ok) {
      setError(`Snapshot rejected: ${check.reason}`);
      return false;
    }
    return commitWithPersistence(next, { saveState, setSnapshot, setError });
  }, [loadFailed]);

  return { snapshot, status, loadFailed, error, setError, commit };
}
