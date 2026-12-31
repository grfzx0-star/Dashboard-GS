const TRIGGER_RE = /^[\s\u0000-\u001F]*[=+\-@]/;

export function escapeCSV(value) {
  let s = String(value ?? '');
  if (TRIGGER_RE.test(s)) s = "'" + s;
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function rowsToCSV(rows) {
  return rows.map((r) => r.map(escapeCSV).join(',')).join('\n');
}

export function exportCSV(rows, filename) {
  const csv = rowsToCSV(rows);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
