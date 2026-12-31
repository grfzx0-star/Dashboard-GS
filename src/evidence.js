/**
 * Phase 2 — evidence lifecycle.
 *
 * Pure snapshot transforms. The deletion rule is fail-closed:
 * an evidence record that is referenced by a verification log cannot be deleted,
 * because `verificationLogs[].evidenceId` is the link that R-01 validates.
 *
 * Note: `newsItems[].evidenceRef` is a free-text source reference (often a URL),
 * not a foreign key to `evidence.id`, so it does not block deletion.
 */

/** How many things point at this evidence record. */
export function evidenceUsage(snapshot, evidenceId) {
  const logs = (snapshot && Array.isArray(snapshot.verificationLogs) ? snapshot.verificationLogs : [])
    .filter((log) => log && log.evidenceId === evidenceId);
  return { logs: logs.length };
}

/** Reasons that block deletion — empty array means it is safe to delete. */
export function evidenceDeleteBlockers(snapshot, evidenceId) {
  const used = evidenceUsage(snapshot, evidenceId);
  if (used.logs > 0) {
    return [`evidence "${evidenceId}" has ${used.logs} verification log ${used.logs === 1 ? 'entry' : 'entries'}`];
  }
  return [];
}

/** Removes an evidence record, or returns null when the removal is not allowed. */
export function deleteEvidence(snapshot, evidenceId) {
  if (!snapshot || !Array.isArray(snapshot.evidence)) return null;
  if (evidenceDeleteBlockers(snapshot, evidenceId).length > 0) return null;
  const evidence = snapshot.evidence.filter((e) => !(e && e.id === evidenceId));
  if (evidence.length === snapshot.evidence.length) return null;
  return { ...snapshot, evidence };
}

/** Updates the title and/or reference of an evidence record. */
export function updateEvidence(snapshot, evidenceId, { title, evidenceRef } = {}) {
  if (!snapshot || !Array.isArray(snapshot.evidence)) return null;
  const nextTitle = typeof title === 'string' ? title.trim() : null;
  if (nextTitle !== null && !nextTitle) return null; // an empty title aborts
  let found = false;
  const evidence = snapshot.evidence.map((e) => {
    if (!e || e.id !== evidenceId) return e;
    found = true;
    return {
      ...e,
      ...(nextTitle !== null ? { title: nextTitle } : {}),
      ...(typeof evidenceRef === 'string' ? { evidenceRef: evidenceRef.trim() } : {}),
    };
  });
  if (!found) return null;
  if (evidence.some((e) => e.state === 'VERIFIED' && !(e.evidenceRef || '').trim())) return null;
  return { ...snapshot, evidence };
}

/** Records that still belong to a project. */
export function projectUsage(snapshot, projectId) {
  const count = (name) =>
    (snapshot && Array.isArray(snapshot[name]) ? snapshot[name] : [])
      .filter((r) => r && r.projectId === projectId).length;
  return {
    evidence: count('evidence'),
    tasks: count('tasks'),
    research: count('research'),
    newsItems: count('newsItems'),
  };
}

/** Removes a project only when nothing points at it. */
export function deleteProject(snapshot, projectId) {
  if (!snapshot || !Array.isArray(snapshot.projects)) return null;
  const usage = projectUsage(snapshot, projectId);
  if (Object.values(usage).some((n) => n > 0)) return null;
  const projects = snapshot.projects.filter((p) => !(p && p.id === projectId));
  if (projects.length === snapshot.projects.length) return null;
  return {
    ...snapshot,
    projects,
    activeProjectId: snapshot.activeProjectId === projectId ? null : snapshot.activeProjectId,
  };
}
