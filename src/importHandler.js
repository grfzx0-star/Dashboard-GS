/**
 * C-4: the side-effect rules of the JSON import, extracted from the React
 * handler so they can be unit-tested without a DOM.
 *
 * Phase 0 adds two guards around it:
 * - a size limit, checked BEFORE the file is read into memory;
 * - staging: the parsed snapshot is returned for a preview and only applied
 *   after the user confirms.
 */
import { prepareImport } from './db.js';

/** 5 MB — anything larger is refused before FileReader is touched. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export const IMPORT_TOO_LARGE = 'File is larger than 5 MB: import rejected.';

export const IMPORT_SIZE_UNKNOWN = 'File size could not be read: import rejected.';

/**
 * Size guard. `file` is anything with a numeric `size` (a File or a test double).
 * Returns a reason to refuse, or null when the file may be read.
 */
export function checkImportSize(file) {
  const size = file && typeof file.size === 'number' ? file.size : null;
  // Fail closed: a file whose size cannot be read is refused rather than assumed small.
  if (size === null || !Number.isFinite(size) || size < 0) return IMPORT_SIZE_UNKNOWN;
  if (size > MAX_IMPORT_BYTES) return IMPORT_TOO_LARGE;
  return null;
}

/** Counts of what an import would replace — shown in the preview. */
export function summarizeImport(state) {
  const s = state || {};
  const n = (v) => (Array.isArray(v) ? v.length : 0);
  return {
    projects: n(s.projects),
    evidence: n(s.evidence),
    tasks: n(s.tasks),
    research: n(s.research),
    newsItems: n(s.newsItems),
    verificationLogs: n(s.verificationLogs),
  };
}

export function handleImportResult(result, { commit, setError }) {
  if (!result || !result.ok) {
    setError((result && result.reason) || 'Invalid JSON: import rejected.');
    return false;
  }
  commit(result.state);
  return true;
}

/**
 * Staging variant of `handleImportResult`: nothing is committed here.
 * The prepared snapshot is handed to `onStaged` for the preview panel.
 */
export function stageImportResult(result, { onStaged, setError }) {
  if (!result || !result.ok) {
    setError((result && result.reason) || 'Invalid JSON: import rejected.');
    return false;
  }
  onStaged(result.state);
  return true;
}

/**
 * Applies a staged snapshot. Awaits the commit so the caller can tell success
 * from failure — the import is only reported as done once IndexedDB has it.
 */
export async function applyStagedImport(state, { commit, setError, expectedRevision } = {}) {
  if (!state) return false;
  let ok = false;
  try {
    ok = expectedRevision === undefined ? await commit(state) : await commit(state, { expectedRevision });
  } catch (err) {
    setError(`Import failed: ${err && err.message ? err.message : err}`);
    return false;
  }
  return !!ok;
}

export const IMPORT_READ_ERROR = 'File could not be read: import aborted.';

/** C-4 / I5: the error side of the FileReader lifecycle. */
export function handleReadError(setError) {
  setError(IMPORT_READ_ERROR);
  return false;
}

/**
 * Wires a FileReader (or a test double) to the import rules.
 * Putting the wiring here means the tests exercise the real onload/onerror
 * callbacks instead of calling `setError` by hand.
 */
export function bindFileReader(reader, { commit, setError }) {
  reader.onload = () => handleImportResult(prepareImport(reader.result), { commit, setError });
  reader.onerror = () => handleReadError(setError);
  return reader;
}

/** Same wiring, but the result is staged for confirmation instead of committed. */
export function bindStagingFileReader(reader, { onStaged, setError }) {
  reader.onload = () => stageImportResult(prepareImport(reader.result), { onStaged, setError });
  reader.onerror = () => handleReadError(setError);
  return reader;
}
