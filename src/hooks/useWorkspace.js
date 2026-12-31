import { useCallback, useEffect, useRef, useState } from 'react';
import { initialSnapshot, validateSnapshot, loadOrMigrate, saveState } from '../db.js';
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
  const commit = useCallback((next) => queueRef.current(() => {
    const blocked = blockedReason();
    if (blocked) { setError(blocked); return false; }
    return persist(next);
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
    // R-03: another tab may have written since we last read. Refresh from
    // IndexedDB so the updater is applied to the newest stored snapshot.
    let base = latestRef.current;
    try {
      base = await loadOrMigrate();
      latestRef.current = base;
    } catch {
      // storage unreadable — fall back to the in-memory snapshot
    }
    const next = updater(base);
    if (!next) return false;
    return persist(next);
  }).catch((err) => {
    setError(`Save failed: ${err && err.message ? err.message : err}`);
    return false;
  }), [blockedReason, persist]);

  return { snapshot, status, loadFailed, error, setError, commit, mutate };
}
