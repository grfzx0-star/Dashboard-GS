import { describe, it, expect } from 'vitest';
import { VERIFICATION_STATES } from './db.js';
import {
  countByState, buildProjectReport, buildReport, reportRows, REPORT_HEADER, activeReportPayload,
} from './reports.js';

function snap(overrides = {}) {
  return {
    activeProjectId: 'p1',
    projects: [
      { id: 'p1', name: 'Alpha', createdAt: 1 },
      { id: 'p2', name: 'Beta', createdAt: 2 },
    ],
    evidence: [
      { id: 'e1', projectId: 'p1', title: 'A1', state: 'VERIFIED', evidenceRef: '' },
      { id: 'e2', projectId: 'p1', title: 'A2', state: 'DEMO_DATA', evidenceRef: '' },
      { id: 'e3', projectId: 'p1', title: 'A3', state: 'VERIFIED', evidenceRef: '' },
      { id: 'e4', projectId: 'p2', title: 'B1', state: 'PENDING_VERIFICATION', evidenceRef: '' },
    ],
    newsItems: [
      { id: 'n1', projectId: 'p1', title: 'N1', verificationState: 'DEMO_DATA' },
      { id: 'n2', projectId: 'p2', title: 'N2', verificationState: 'DEMO_DATA' },
    ],
    tasks: [
      { id: 't1', projectId: 'p1', title: 'T1', done: false },
      { id: 't2', projectId: 'p2', title: 'T2', done: false },
    ],
    research: [{ id: 'r1', projectId: 'p1', title: 'R1' }],
    verificationLogs: [],
    settings: { language: 'en' },
    schemaVersion: 3,
    ...overrides,
  };
}

describe('reports — countByState', () => {
  it('returns a zero entry for every verification state', () => {
    const counts = countByState([]);
    expect(Object.keys(counts).sort()).toEqual([...VERIFICATION_STATES].sort());
    expect(Object.values(counts).every((n) => n === 0)).toBe(true);
  });

  it('keeps DEMO_DATA separated from VERIFIED', () => {
    const counts = countByState(snap().evidence);
    expect(counts.VERIFIED).toBe(2);
    expect(counts.DEMO_DATA).toBe(1);
    expect(counts.PENDING_VERIFICATION).toBe(1);
    expect(counts.ASSUMPTION).toBe(0);
  });

  it('ignores unknown states and malformed entries', () => {
    const counts = countByState([
      { state: 'NOT_A_STATE' },
      null,
      undefined,
      { state: 'VERIFIED' },
    ]);
    expect(counts.VERIFIED).toBe(1);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('accepts a custom field name (news uses verificationState)', () => {
    const counts = countByState(snap().newsItems, 'verificationState');
    expect(counts.DEMO_DATA).toBe(2);
    expect(counts.VERIFIED).toBe(0);
  });

  it('tolerates a non-array input', () => {
    expect(countByState(null).VERIFIED).toBe(0);
    expect(countByState('nope').DEMO_DATA).toBe(0);
  });
});

describe('reports — isolation (F-UI-1)', () => {
  it('counts only the records of the given project', () => {
    const alpha = buildProjectReport(snap(), 'p1');
    expect(alpha.counts.evidence).toBe(3);
    expect(alpha.evidenceByState.VERIFIED).toBe(2);
    expect(alpha.evidenceByState.PENDING_VERIFICATION).toBe(0); // e4 belongs to Beta

    const beta = buildProjectReport(snap(), 'p2');
    expect(beta.counts.evidence).toBe(1);
    expect(beta.evidenceByState.PENDING_VERIFICATION).toBe(1);
    expect(beta.evidenceByState.VERIFIED).toBe(0);
  });

  it('a project with no records reports zeros, not another project’s numbers', () => {
    const s = snap({ projects: [...snap().projects, { id: 'p3', name: 'Gamma', createdAt: 3 }] });
    const gamma = buildProjectReport(s, 'p3');
    expect(gamma.counts).toEqual({ evidence: 0, news: 0, tasks: 0, research: 0 });
    expect(Object.values(gamma.evidenceByState).every((n) => n === 0)).toBe(true);
  });

  it('an unknown project id yields an empty report', () => {
    const ghost = buildProjectReport(snap(), 'does-not-exist');
    expect(ghost.name).toBe('');
    expect(ghost.counts.evidence).toBe(0);
    expect(ghost.counts.news).toBe(0);
  });

  it('keeps list lengths aligned with their collections', () => {
    const r = buildProjectReport(snap(), 'p1');
    expect(r.counts).toEqual({ evidence: 3, news: 1, tasks: 1, research: 1 });
  });
});

describe('reports — buildReport', () => {
  it('builds one entry per project and marks the active one', () => {
    const report = buildReport(snap());
    expect(report.projects).toHaveLength(2);
    expect(report.activeProjectId).toBe('p1');
    expect(report.active.name).toBe('Alpha');
    expect(report.projects.map((p) => p.name)).toEqual(['Alpha', 'Beta']);
  });

  it('active is null when no project is selected', () => {
    const report = buildReport(snap({ activeProjectId: null }));
    expect(report.active).toBeNull();
    expect(report.projects).toHaveLength(2);
  });

  it('handles an empty snapshot', () => {
    const report = buildReport({
      projects: [], evidence: [], newsItems: [], tasks: [], research: [],
      activeProjectId: null, settings: { language: 'en' }, schemaVersion: 3, verificationLogs: [],
    });
    expect(report.projects).toEqual([]);
    expect(report.active).toBeNull();
  });

  it('survives a snapshot with missing collections', () => {
    const report = buildReport({ projects: [{ id: 'p1', name: 'Alpha' }], activeProjectId: 'p1' });
    expect(report.projects[0].counts.evidence).toBe(0);
    expect(report.active.counts.news).toBe(0);
  });

  it('is pure: generatedAt comes from the caller, null by default', () => {
    expect(buildReport(snap()).generatedAt).toBeNull();
    expect(buildReport(snap(), 1700000000000).generatedAt).toBe(1700000000000);
    expect(buildReport(snap())).toEqual(buildReport(snap()));
  });
});

describe('reports — CSV rows', () => {
  it('one row per project, header width matches', () => {
    const rows = reportRows(buildReport(snap()));
    expect(rows).toHaveLength(2);
    rows.forEach((row) => expect(row).toHaveLength(REPORT_HEADER.length));
  });

  it('keeps the state columns separated in the row (evidence and news)', () => {
    const [alpha] = reportRows(buildReport(snap()));
    // projectId, name, evidence, ev VERIFIED/PENDING/ASSUMPTION/DEMO,
    // news, news VERIFIED/PENDING/ASSUMPTION/DEMO, tasks, research
    expect(alpha).toEqual(['p1', 'Alpha', 3, 2, 0, 0, 1, 1, 0, 0, 0, 1, 1, 1]);
  });

  it('an empty report produces no rows', () => {
    expect(reportRows({ projects: [] })).toEqual([]);
  });
});

describe('reports — JSON export payload is scoped to the active project', () => {
  it('carries only the active project', () => {
    const payload = activeReportPayload(buildReport(snap()), 42);
    expect(payload.generatedAt).toBe(42);
    expect(payload.project.name).toBe('Alpha');
    expect(payload.project.projectId).toBe('p1');
    expect(payload).not.toHaveProperty('projects');
    expect(JSON.stringify(payload)).not.toContain('Beta');
  });

  it('returns null when no project is active', () => {
    expect(activeReportPayload(buildReport(snap({ activeProjectId: null })), 42)).toBeNull();
  });

  it('never leaks another project’s counters into the payload', () => {
    const payload = activeReportPayload(buildReport(snap()), 1);
    // Alpha: 3 evidence (2 VERIFIED, 1 DEMO_DATA); Beta's pending record must not appear
    expect(payload.project.evidenceByState.PENDING_VERIFICATION).toBe(0);
    expect(payload.project.counts.evidence).toBe(3);
  });
});
