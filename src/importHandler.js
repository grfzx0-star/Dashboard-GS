/**
 * C-4: the side-effect rules of the JSON import, extracted from the React
 * handler so they can be unit-tested without a DOM.
 */
import { prepareImport } from './db.js';

export function handleImportResult(result, { commit, setError }) {
  if (!result || !result.ok) {
    setError((result && result.reason) || 'Invalid JSON: import rejected.');
    return false;
  }
  commit(result.state);
  return true;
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
