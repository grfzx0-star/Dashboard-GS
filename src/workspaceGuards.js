/**
 * Phase 0 — hydration lock guard.
 *
 * Status contract: 'hydrating' | 'ready' | 'error'.
 * - 'hydrating' — the workspace is still being read from IndexedDB.
 * - 'ready'     — the read finished successfully (or failed and `loadFailed`
 *                 records that — see below).
 * - 'error'     — the read failed; the UI shows the failure explicitly.
 *
 * A write is refused in every state except 'ready' with storage readable.
 * Returns the reason, or null when the write may proceed.
 */
export function writeBlockedReason({ status, loadFailed }) {
  if (status === 'error') {
    return 'Loading the workspace failed — saving is disabled to protect existing data.';
  }
  if (status !== 'ready') return 'Workspace is still loading — the change was not applied.';
  if (loadFailed) return 'Storage is unreadable — saving is disabled to protect existing data.';
  return null;
}
