/**
 * Phase 0 — hydration lock guard.
 *
 * A write is refused while the workspace is still being read from IndexedDB,
 * and while storage is known to be unreadable. Returns the reason, or null when
 * the write may proceed.
 */
export function writeBlockedReason({ status, loadFailed }) {
  if (status !== 'ready') return 'Workspace is still loading — the change was not applied.';
  if (loadFailed) return 'Storage is unreadable — saving is disabled to protect existing data.';
  return null;
}
