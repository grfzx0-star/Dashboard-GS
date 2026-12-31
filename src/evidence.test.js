import { describe, it, expect } from 'vitest';
import {
  evidenceUsage, evidenceDeleteBlockers, deleteEvidence, updateEvidence,
  projectUsage, deleteProject,
} from './evidence.js';

function base() {
  return {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }, { id: 'p2', name: 'Empty', createdAt: 2 }],
    activeProjectId: 'p1',
    evidence: [
      { id: 'e1', projectId: 'p1', title: 'Used', state: 'VERIFIED', evidenceRef: 'EVD-1' },
      { id: 'e2', projectId: 'p1', title: 'Free', state: 'PENDING_VERIFICATION', evidenceRef: '' },
    ],
    tasks: [{ id: 't1', projectId: 'p1', title: 'T', done: false }],
    research: [], newsItems: [{ id: 'n1', projectId: 'p1', title: 'N', verificationState: 'DEMO_DATA', evidenceRef: 'https://example.com/a' }],
    verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'PENDING_VERIFICATION', to: 'VERIFIED', timestamp: 1 }],
    settings: { language: 'en' },
  };
}

describe('evidence — fail-closed delete', () => {
  it('counts the logs that reference an evidence record', () => {
    expect(evidenceUsage(base(), 'e1')).toEqual({ logs: 1 });
    expect(evidenceUsage(base(), 'e2')).toEqual({ logs: 0 });
  });

  it('blocks deletion with the count in the message', () => {
    const blockers = evidenceDeleteBlockers(base(), 'e1');
    expect(blockers).toHaveLength(1);
    expect(blockers[0]).toContain('1 verification log entry');
  });

  it('refuses to delete referenced evidence', () => {
    expect(deleteEvidence(base(), 'e1')).toBeNull();
  });

  it('allows deleting unreferenced evidence', () => {
    const s = deleteEvidence(base(), 'e2');
    expect(s.evidence.map((e) => e.id)).toEqual(['e1']);
  });

  it('returns null for unknown evidence', () => {
    expect(deleteEvidence(base(), 'ghost')).toBeNull();
  });

  it('a newsItem evidenceRef is a free-text source, not a foreign key', () => {
    // deleting e2 must not be blocked by the news item that carries a URL
    expect(deleteEvidence(base(), 'e2')).not.toBeNull();
  });
});

describe('evidence — update', () => {
  it('renames and trims', () => {
    expect(updateEvidence(base(), 'e2', { title: '  New  ' }).evidence[1].title).toBe('New');
  });

  it('updates the reference', () => {
    expect(updateEvidence(base(), 'e2', { evidenceRef: ' EVD-9 ' }).evidence[1].evidenceRef).toBe('EVD-9');
  });

  it('an empty title aborts', () => {
    expect(updateEvidence(base(), 'e2', { title: '   ' })).toBeNull();
  });

  it('refuses to clear the reference of a VERIFIED record', () => {
    expect(updateEvidence(base(), 'e1', { evidenceRef: '' })).toBeNull();
  });

  it('returns null for unknown evidence', () => {
    expect(updateEvidence(base(), 'ghost', { title: 'X' })).toBeNull();
  });
});

describe('projects — fail-closed delete', () => {
  it('reports the records a project still owns', () => {
    expect(projectUsage(base(), 'p1')).toEqual({ evidence: 2, tasks: 1, research: 0, newsItems: 1 });
    expect(projectUsage(base(), 'p2')).toEqual({ evidence: 0, tasks: 0, research: 0, newsItems: 0 });
  });

  it('refuses to delete a project that still owns records', () => {
    expect(deleteProject(base(), 'p1')).toBeNull();
  });

  it('deletes an empty project and clears activeProjectId', () => {
    const s = { ...base(), activeProjectId: 'p2' };
    const out = deleteProject(s, 'p2');
    expect(out.projects.map((p) => p.id)).toEqual(['p1']);
    expect(out.activeProjectId).toBeNull();
  });

  it('returns null for an unknown project', () => {
    expect(deleteProject(base(), 'ghost')).toBeNull();
  });
});
