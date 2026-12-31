import { useCallback, useEffect, useRef, useState } from 'react';
import { initialSnapshot, validateSnapshot, loadOrMigrate, saveState, saveStateIfRevision } from '../db.js';
import { commitWithPersistence } from '../persistence.js';
import { createMutationQueue } from '../mutationQueue.js';
import { writeBlockedReason } from '../workspaceGuards.js';

/**
 * Owns the workspace snapshot and everything that reads or writes it.
 *
 * Phase 0 hardening:
 * - hydration lock: no write is accepted while `status !== 'ready'`, so a write
 *   can never land on the placeholder snapshot before IndexedDB has been read;
 * - a failed load flips `loadFailed` and disables saving;
 * - serialised mutations: `mutate(updater)` runs through a queue and always
 *   receives the newest snapshot, so concurrent handlers cannot lose an update;
 * - every write still validates first and goes through `commitWithPersistence()`,
 *   which saves before updating React state.
 */
export function useWorkspace() {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [status, setStatus] = useState('hydrating');
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState('');

  const latestRef = useRef(initialSnapshot);
  const statusRef = useRef('hydrating');
  const loadFailedRef = useRef(false);
  const queueRef = useRef(null);
  if (queueRef.current === null) queueRef.current = createMutationQueue();

  useEffect(() => {
    let alive = true;
    loadOrMigrate()
      .then((loaded) => {
        if (!alive) return;
        latestRef.current = loaded;
        statusRef.current = 'ready';
        setSnapshot(loaded);
        setStatus('ready');
      })
      .catch((err) => {
        if (!alive) return;
        loadFailedRef.current = true;
        statusRef.current = 'error';
        setLoadFailed(true);
        setError(`Load failed: ${err && err.message ? err.message : err}`);
        setStatus('error');
      });
    return () => { alive = false; };
  }, []);

  /** Why a write is refused right now, or null when it is allowed. */
  const blockedReason = useCallback(
    () => writeBlockedReason({ status: statusRef.current, loadFailed: loadFailedRef.current }),
    [],
  );

  const persist = useCallback(async (next) => {
    const check = validateSnapshot(next);
    if (!check.ok) {
      setError(`Snapshot rejected: ${check.reason}`);
      return false;
    }
    const ok = await commitWithPersistence(next, { saveState, setSnapshot, setError });
    if (ok) latestRef.current = next;
    return ok;
  }, []);

  /** Replace the whole snapshot (used by the import path). */
  const commit = useCallback((next, options = {}) => queueRef.current(async () => {
    const blocked = blockedReason();
    if (blocked) { setError(blocked); return false; }

    const check = validateSnapshot(next);
    if (!check.ok) { setError(`Snapshot rejected: ${check.reason}`); return false; }

    // R-03: the import path goes through the same compare-and-set write.
    let expected = typeof latestRef.current.revision === 'number' ? latestRef.current.revision : 0;
    if (typeof options.expectedRevision === 'number') {
      // the preview was built on that revision — refuse if it moved meanwhile
      expected = options.expectedRevision;
    } else {
      try {
        const base = await loadOrMigrate();
        expected = typeof base.revision === 'number' ? base.revision : 0;
      } catch { /* keep the in-memory revision */ }
    }

    const result = await saveStateIfRevision(next, expected);
    if (!result.ok) {
      setError('Another tab changed the workspace — the import was not saved. Reload and try again.');
      return false;
    }
    const saved = { ...next, revision: result.revision };
    latestRef.current = saved;
    setSnapshot(saved);
    setError('');
    return true;
  }).catch((err) => {
    setError(`Save failed: ${err && err.message ? err.message : err}`);
    return false;
  }), [blockedReason, persist]);

  /**
   * Apply a change against the newest snapshot.
   * `updater(snapshot)` returns the next snapshot, or a falsy value to abort.
   */
  const mutate = useCallback((updater) => queueRef.current(async () => {
    const blocked = blockedReason();
    if (blocked) { setError(blocked); return false; }

    // R-03: read-modify-write with a revision check inside one transaction.
    // A concurrent tab that wrote first makes saveStateIfRevision() refuse, we
    // re-read once and re-apply the updater against the newer snapshot.
    for (let attempt = 0; attempt < 2; attempt++) {
      let base = latestRef.current;
      try {
        base = await loadOrMigrate();
      } catch {
        // storage unreadable — fall back to the in-memory snapshot
      }
      const expected = typeof base.revision === 'number' ? base.revision : 0;

      const next = updater(base);
      if (!next) return false;

      const check = validateSnapshot(next);
      if (!check.ok) { setError(`Snapshot rejected: ${check.reason}`); return false; }

      let result;
      try {
        result = await saveStateIfRevision(next, expected);
      } catch (err) {
        setError(`Save failed: ${err && err.message ? err.message : err}`);
        return false;
      }

      if (result.ok) {
        const saved = { ...next, revision: result.revision };
        latestRef.current = saved;
        setSnapshot(saved);
        setError('');
        return true;
      }
      // conflict — loop once more with the newer snapshot
    }
    setError('Another tab changed the workspace — the change was not saved. Reload and try again.');
    return false;
  }).catch((err) => {
    setError(`Save failed: ${err && err.message ? err.message : err}`);
    return false;
  }), [blockedReason, persist]);

  return { snapshot, status, loadFailed, error, setError, commit, mutate };
}
