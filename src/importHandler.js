/**
 * C-4: the side-effect rules of the JSON import, extracted from the React
 * handler so they can be unit-tested without a DOM.
 */
export function handleImportResult(result, { commit, setError }) {
  if (!result || !result.ok) {
    setError((result && result.reason) || 'Invalid JSON: import rejected.');
    return false;
  }
  commit(result.state);
  return true;
}

export const IMPORT_READ_ERROR = 'File could not be read: import aborted.';
