import { VERIFICATION_STATES, filterByProject } from './db.js';

/**
 * Report building for the Reports tab.
 *
 * Pure functions over the snapshot — no DOM, no storage access, so they can be
 * unit-tested and reused by both the CSV and the JSON export.
 *
 * Every collection goes through `filterByProject()`, so a report can never show
 * another project's rows (the F-UI-1 rule extended to exports).
 */

/** Counts records per verification state. Unknown states are ignored. */
export function countByState(items, field = 'state') {
  const counts = Object.fromEntries(VERIFICATION_STATES.map((s) => [s, 0]));
  for (const item of Array.isArray(items) ? items : []) {
    const state = item ? item[field] : undefined;
    if (VERIFICATION_STATES.includes(state)) counts[state] += 1;
  }
  return counts;
}

/** Summary for one project. */
export function buildProjectReport(snapshot, projectId) {
  const project = (snapshot.projects || []).find((p) => p.id === projectId) || null;
  const evidence = filterByProject(snapshot.evidence, projectId);
  const news = filterByProject(snapshot.newsItems, projectId);
  const tasks = filterByProject(snapshot.tasks, projectId);
  const research = filterByProject(snapshot.research, projectId);

  return {
    projectId,
    name: project ? project.name : '',
    counts: {
      evidence: evidence.length,
      news: news.length,
      tasks: tasks.length,
      research: research.length,
    },
    evidenceByState: countByState(evidence),
    newsByState: countByState(news, 'verificationState'),
  };
}

/**
 * Report for every project, plus the active-project summary.
 *
 * Pure: the caller supplies the timestamp. `buildReport(snapshot)` leaves
 * `generatedAt` null so two calls on the same snapshot compare equal.
 */
export function buildReport(snapshot, generatedAt = null) {
  const projects = (snapshot.projects || []).map((p) => buildProjectReport(snapshot, p.id));
  const active = projects.find((p) => p.projectId === snapshot.activeProjectId) || null;
  return {
    generatedAt,
    activeProjectId: snapshot.activeProjectId || null,
    projects,
    active,
  };
}

/**
 * The payload written by the JSON export: the active project only.
 *
 * The CSV export stays one row per project (each row already filtered by
 * `filterByProject`); the JSON export is deliberately scoped to the active
 * project so a single file never carries another project's records.
 */
export function activeReportPayload(report, generatedAt = null) {
  if (!report || !report.active) return null;
  return { generatedAt, activeProjectId: report.activeProjectId, project: report.active };
}

/** Header row for the CSV export. */
export const REPORT_HEADER = [
  'projectId', 'project', 'evidence', 'verified', 'pending', 'assumption', 'demo',
  'news', 'news_verified', 'news_pending', 'news_assumption', 'news_demo',
  'tasks', 'research',
];

/** Flat rows for the CSV export — one row per project. */
export function reportRows(report) {
  return (report.projects || []).map((p) => [
    p.projectId,
    p.name,
    p.counts.evidence,
    p.evidenceByState.VERIFIED,
    p.evidenceByState.PENDING_VERIFICATION,
    p.evidenceByState.ASSUMPTION,
    p.evidenceByState.DEMO_DATA,
    p.counts.news,
    p.newsByState.VERIFIED,
    p.newsByState.PENDING_VERIFICATION,
    p.newsByState.ASSUMPTION,
    p.newsByState.DEMO_DATA,
    p.counts.tasks,
    p.counts.research,
  ]);
}
