import { VERIFICATION_STATES } from '../db.js';
import { rowsToCSV } from '../csv.js';
import { buildReport, reportRows, REPORT_HEADER } from '../reports.js';
import { StatCard } from '../ui/badges.jsx';
import { download } from '../utils.js';

export function ReportsTab({ snapshot, t }) {
  const report = buildReport(snapshot);
  const active = report.active;

  function exportCsv() {
    const rows = [REPORT_HEADER, ...reportRows(report)];
    download('dashboard-gs-report.csv', '\uFEFF' + rowsToCSV(rows), 'text/csv;charset=utf-8;');
  }

  function exportJson() {
    download('dashboard-gs-report.json', JSON.stringify(report, null, 2), 'application/json');
  }

  return (
    <section className="card">
      <h2>{t('reports')}</h2>
      <p className="notice">{t('projectIsolationNote')}</p>

      <div className="row">
        <button className="btn secondary" type="button" onClick={exportCsv}>{t('exportCSV')}</button>
        <button className="btn secondary" type="button" onClick={exportJson}>{t('exportJSON')}</button>
      </div>

      {active ? (
        <>
          <ul className="list" style={{ marginTop: 12 }}>
            <StatCard label={t('projects')} value={active.name} />
            <StatCard label={t('evidence')} value={active.counts.evidence} />
            <StatCard label={t('aiNews')} value={active.counts.news} />
            <StatCard label={t('tasks')} value={active.counts.tasks} />
            <StatCard label={t('research')} value={active.counts.research} />
          </ul>

          <ul className="list" style={{ marginTop: 12 }}>
            {VERIFICATION_STATES.map((s) => (
              <StatCard key={s} label={t(s)} value={active.evidenceByState[s]} />
            ))}
          </ul>
        </>
      ) : (
        <p className="notice" style={{ marginTop: 12 }}>{t('noProject')}</p>
      )}

      <ul className="list" style={{ marginTop: 12 }}>
        {report.projects.map((p) => (
          <li className="list-item" key={p.projectId}>
            <span>{p.name || p.projectId.slice(0, 8)}</span>
            <span className="mono">
              {p.counts.evidence} / {p.counts.news} / {p.counts.tasks} / {p.counts.research}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
