import { describe, it, expect } from 'vitest';
import { validateSnapshot, prepareImport, canTransition, markLegacyLogs, isLegacyDemoLog } from './db.js';

function base(overrides = {}) {
  return {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
    activeProjectId: 'p1',
    evidence: [],
    tasks: [],
    research: [],
    newsItems: [],
    verificationLogs: [],
    settings: { language: 'en', theme: 'light' },
    ...overrides,
  };
}

describe('Phase 1 — VERIFIED requires an evidence reference', () => {
  it('rejects a VERIFIED evidence record with no evidenceRef', () => {
    const r = validateSnapshot(base({
      evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'VERIFIED', evidenceRef: '' }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('VERIFIED_WITHOUT_EVIDENCE');
  });

  it('accepts a VERIFIED evidence record with an evidenceRef', () => {
    const r = validateSnapshot(base({
      evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'VERIFIED', evidenceRef: 'ref-1' }],
    }));
    expect(r.ok).toBe(true);
  });

  it('does not require an evidenceRef for non-VERIFIED states', () => {
    const r = validateSnapshot(base({
      evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'DEMO_DATA', evidenceRef: '' }],
    }));
    expect(r.ok).toBe(true);
  });
});

describe('Phase 1 — unique ids', () => {
  it('rejects a record without an id', () => {
    const r = validateSnapshot(base({
      tasks: [{ projectId: 'p1', title: 'T', done: false }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('MISSING_ID');
  });

  it('rejects a duplicate id inside a collection', () => {
    const r = validateSnapshot(base({
      tasks: [
        { id: 't1', projectId: 'p1', title: 'A', done: false },
        { id: 't1', projectId: 'p1', title: 'B', done: false },
      ],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('DUPLICATE_ID');
    expect(r.reason).toContain('t1');
  });

  it('the same id in two different collections is allowed', () => {
    const r = validateSnapshot(base({
      tasks: [{ id: 'x1', projectId: 'p1', title: 'A', done: false }],
      research: [{ id: 'x1', projectId: 'p1', title: 'R' }],
    }));
    expect(r.ok).toBe(true);
  });

  it('rejects duplicate project ids', () => {
    const r = validateSnapshot(base({
      projects: [
        { id: 'p1', name: 'Alpha', createdAt: 1 },
        { id: 'p1', name: 'Beta', createdAt: 2 },
      ],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('DUPLICATE_ID');
  });
});

describe('Phase 1 — referential integrity', () => {
  it('rejects a record pointing at an unknown project', () => {
    const r = validateSnapshot(base({
      evidence: [{ id: 'e1', projectId: 'ghost', title: 'A', state: 'DEMO_DATA', evidenceRef: '' }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_PROJECT_REFERENCE');
    expect(r.reason).toContain('ghost');
  });

  it('rejects an activeProjectId that does not exist', () => {
    const r = validateSnapshot(base({ activeProjectId: 'nope' }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_ACTIVE_PROJECT');
  });

  it('accepts activeProjectId = null', () => {
    expect(validateSnapshot(base({ activeProjectId: null })).ok).toBe(true);
  });

  it('rejects activeProjectId = undefined', () => {
    const s = base();
    delete s.activeProjectId;
    const r = validateSnapshot(s);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_ACTIVE_PROJECT');
  });

  it('accepts an empty workspace', () => {
    expect(validateSnapshot(base({ projects: [], activeProjectId: null })).ok).toBe(true);
  });
});

describe('Phase 1 — verification log structure', () => {
  const goodLog = {
    id: 'l1', evidenceId: 'e1', from: 'PENDING_VERIFICATION', to: 'VERIFIED',
    reason: '', actor: 'ui', timestamp: 1700000000000,
  };

  const goodEvidence = { id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' };

  it('accepts a well-formed log entry', () => {
    expect(validateSnapshot(base({ evidence: [goodEvidence], verificationLogs: [goodLog] })).ok).toBe(true);
  });

  it('R-01 — rejects a log that points at an evidence record that does not exist', () => {
    const r = validateSnapshot(base({ verificationLogs: [goodLog] })); // no evidence at all
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_VERIFICATION_LOG');
    expect(r.reason).toContain('unknown evidenceId');
  });

  it('R-02 — rejects a transition the state machine does not allow', () => {
    // DEMO_DATA -> ASSUMPTION is not an allowed transition
    const r = validateSnapshot(base({
      evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'DEMO_DATA', evidenceRef: '' }],
      verificationLogs: [{ ...goodLog, from: 'DEMO_DATA', to: 'ASSUMPTION' }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_TRANSITION');
  });

  it('R-02 — accepts a transition the state machine allows', () => {
    const r = validateSnapshot(base({ evidence: [goodEvidence], verificationLogs: [goodLog] }));
    expect(r.ok).toBe(true);
  });

  it('rejects an invalid transition state', () => {
    const r = validateSnapshot(base({ verificationLogs: [{ ...goodLog, to: 'BOGUS' }] }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_VERIFICATION_LOG');
  });

  it('rejects a log entry without evidenceId', () => {
    const r = validateSnapshot(base({ verificationLogs: [{ ...goodLog, evidenceId: '' }] }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_VERIFICATION_LOG');
  });

  it('rejects a log entry without a numeric timestamp', () => {
    const r = validateSnapshot(base({ verificationLogs: [{ ...goodLog, timestamp: 'yesterday' }] }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_VERIFICATION_LOG');
  });
});

describe('Phase 1 — research date and url rules match news', () => {
  it('rejects an impossible research date', () => {
    const r = validateSnapshot(base({
      research: [{ id: 'r1', projectId: 'p1', headline: 'H', date: '2026-02-31' }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('research');
    expect(r.reason).toContain('date');
  });

  it('rejects a non-http research url', () => {
    const r = validateSnapshot(base({
      research: [{ id: 'r1', projectId: 'p1', headline: 'H', url: 'javascript:alert(1)' }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('scheme not allowed');
  });

  it('rejects a malformed research url', () => {
    const r = validateSnapshot(base({
      research: [{ id: 'r1', projectId: 'p1', headline: 'H', url: 'not a url' }],
    }));
    expect(r.ok).toBe(false);
  });

  it('accepts a valid research date and url', () => {
    const r = validateSnapshot(base({
      research: [{ id: 'r1', projectId: 'p1', headline: 'H', date: '2026-12-31', url: 'https://example.org/a' }],
    }));
    expect(r.ok).toBe(true);
  });

  it('accepts research without a date or url', () => {
    expect(validateSnapshot(base({
      research: [{ id: 'r1', projectId: 'p1', headline: 'H' }],
    })).ok).toBe(true);
  });
});

describe('Phase 1 — import normalises a missing activeProjectId', () => {
  const withProject = {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
    evidence: [], tasks: [], research: [], newsItems: [], verificationLogs: [],
    settings: { language: 'en' },
  };

  it('accepts a file that omits activeProjectId and sets it to null', () => {
    const r = prepareImport(JSON.stringify(withProject));
    expect(r.ok).toBe(true);
    expect(r.state.activeProjectId).toBeNull();
  });

  it('still rejects a file whose activeProjectId points nowhere', () => {
    const r = prepareImport(JSON.stringify({ ...withProject, activeProjectId: 'ghost' }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_ACTIVE_PROJECT');
  });
});

describe('D8a — DEMO_DATA is a terminal state', () => {
  it('does not allow leaving DEMO_DATA', () => {
    expect(canTransition('DEMO_DATA', 'PENDING_VERIFICATION')).toBe(false);
    expect(canTransition('DEMO_DATA', 'VERIFIED')).toBe(false);
    expect(canTransition('DEMO_DATA', 'ASSUMPTION')).toBe(false);
  });

  it('rejects a new log that leaves DEMO_DATA', () => {
    const r = validateSnapshot(base({
      evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' }],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: 1 }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_TRANSITION');
  });

  it('recognises any DEMO_DATA log stored locally before D8a', () => {
    expect(isLegacyDemoLog({ from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: 1 })).toBe(true);
    // a workspace written between #40 and #41 may carry this shape and must not reset
    expect(isLegacyDemoLog({ from: 'DEMO_DATA', to: 'VERIFIED', timestamp: 1 })).toBe(true);
    // no date cutoff: an already stored log is kept whatever its date
    expect(isLegacyDemoLog({ from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: Date.parse('2026-12-31T00:00:00Z') })).toBe(true);
    expect(isLegacyDemoLog({ from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: 'x' })).toBe(false);
  });

  it('keeps a legacy log valid once it is marked', () => {
    const legacy = markLegacyLogs({
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: 1 }],
    });
    expect(legacy.verificationLogs[0].legacy).toBe(true);

    const r = validateSnapshot(base({
      evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' }],
      verificationLogs: legacy.verificationLogs,
    }));
    expect(r.ok).toBe(true);
  });

  it('markLegacyLogs leaves other logs untouched', () => {
    const s = { verificationLogs: [{ id: 'l2', evidenceId: 'e1', from: 'PENDING_VERIFICATION', to: 'VERIFIED', timestamp: 1 }] };
    expect(markLegacyLogs(s)).toBe(s);
  });
});

describe('D8a — prepareImport keeps pre-D8a exports importable', () => {
  const legacyExport = {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
    activeProjectId: 'p1',
    evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' }],
    tasks: [], research: [], newsItems: [],
    verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: 1 }],
    settings: { language: 'en' },
  };

  it('imports its own export and re-marks the DEMO_DATA history', () => {
    const r = prepareImport(JSON.stringify(legacyExport));
    expect(r.ok).toBe(true);
    expect(r.state.verificationLogs[0].legacy).toBe(true);
  });

  it('ignores an incoming legacy flag (it is re-derived, not trusted)', () => {
    const forged = { ...legacyExport, verificationLogs: [{ ...legacyExport.verificationLogs[0], from: 'ASSUMPTION', to: 'VERIFIED', legacy: true }] };
    const r = prepareImport(JSON.stringify(forged));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_TRANSITION');
  });

  it('rejects an illegal transition that is not DEMO_DATA history', () => {
    const bad = { ...legacyExport, verificationLogs: [{ ...legacyExport.verificationLogs[0], from: 'ASSUMPTION', to: 'VERIFIED' }] };
    const r = prepareImport(JSON.stringify(bad));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_TRANSITION');
  });
});

describe('D8a — a log cannot claim the legacy exemption for itself', () => {
  const ev = { id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' };

  it('accepts a stored DEMO_DATA -> PENDING_VERIFICATION log, whatever its date', () => {
    const r = validateSnapshot(base({
      evidence: [ev],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: Date.now(), legacy: true }],
    }));
    expect(r.ok).toBe(true);
  });

  it('accepts a locally stored DEMO_DATA log whatever its target', () => {
    const r = validateSnapshot(base({
      evidence: [{ ...ev, state: 'VERIFIED', evidenceRef: 'r' }],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'DEMO_DATA', to: 'VERIFIED', timestamp: 1, legacy: true }],
    }));
    expect(r.ok).toBe(true);
  });

  it('still rejects a legacy flag on a non-DEMO_DATA log', () => {
    const r = validateSnapshot(base({
      evidence: [ev],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'ASSUMPTION', to: 'VERIFIED', timestamp: 1, legacy: true }],
    }));
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_LEGACY_LOG');
  });

  it('accepts a genuine pre-D8a log', () => {
    const r = validateSnapshot(base({
      evidence: [ev],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'DEMO_DATA', to: 'PENDING_VERIFICATION', timestamp: 1, legacy: true }],
    }));
    expect(r.ok).toBe(true);
  });
});

describe('D10 — nothing arrives as VERIFIED', () => {
  const baseState = {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
    activeProjectId: 'p1',
    evidence: [
      { id: 'e1', projectId: 'p1', title: 'forged', state: 'VERIFIED', evidenceRef: 'made up' },
      { id: 'e2', projectId: 'p1', title: 'demo', state: 'DEMO_DATA', evidenceRef: '' },
    ],
    tasks: [], research: [],
    newsItems: [{ id: 'n1', projectId: 'p1', title: 'N', verificationState: 'VERIFIED', evidenceRef: 'whatever' }],
    verificationLogs: [],
    settings: { language: 'en' },
  };

  it('demotes an imported VERIFIED evidence that has no history at all', () => {
    const r = prepareImport(JSON.stringify(baseState));
    expect(r.ok).toBe(true);
    const ev = r.state.evidence.find((e) => e.id === 'e1');
    expect(ev.state).toBe('PENDING_VERIFICATION');
  });

  it('records the demotion as an import_reset event', () => {
    const r = prepareImport(JSON.stringify(baseState));
    const log = r.state.verificationLogs.find((l) => l.event === 'import_reset');
    expect(log).toBeTruthy();
    expect(log.evidenceId).toBe('e1');
    expect(log.from).toBe('VERIFIED');
    expect(log.to).toBe('PENDING_VERIFICATION');
  });

  it('demotes an imported VERIFIED news item too', () => {
    const r = prepareImport(JSON.stringify(baseState));
    expect(r.state.newsItems[0].verificationState).toBe('PENDING_VERIFICATION');
  });

  it('leaves DEMO_DATA as DEMO_DATA (D8a)', () => {
    const r = prepareImport(JSON.stringify(baseState));
    expect(r.state.evidence.find((e) => e.id === 'e2').state).toBe('DEMO_DATA');
  });

  it('ignores a revision value coming from the file', () => {
    const r = prepareImport(JSON.stringify({ ...baseState, revision: 99 }));
    expect(r.state.revision).toBeUndefined();
  });

  it('export -> import -> restore keeps the workspace and re-demotes VERIFIED', () => {
    const exported = JSON.stringify(baseState);
    const imported = prepareImport(exported);
    expect(imported.ok).toBe(true);
    expect(imported.state.projects).toHaveLength(1);
    expect(imported.state.evidence).toHaveLength(2);
    expect(imported.state.evidence.filter((e) => e.state === 'VERIFIED')).toHaveLength(0);
  });
});

describe('D10 — import_reset does not become a general transition bypass', () => {
  const ev = { id: 'e1', projectId: 'p1', title: 'A', state: 'PENDING_VERIFICATION', evidenceRef: '' };

  it('rejects import_reset on any other transition', () => {
    const r = validateSnapshot({
      schemaVersion: 3,
      projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
      activeProjectId: 'p1',
      evidence: [ev], tasks: [], research: [], newsItems: [],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'ASSUMPTION', to: 'VERIFIED', timestamp: 1, event: 'import_reset' }],
      settings: { language: 'en' },
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('INVALID_TRANSITION');
  });

  it('accepts import_reset only as VERIFIED -> PENDING_VERIFICATION', () => {
    const r = validateSnapshot({
      schemaVersion: 3,
      projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
      activeProjectId: 'p1',
      evidence: [ev], tasks: [], research: [], newsItems: [],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'VERIFIED', to: 'PENDING_VERIFICATION', timestamp: 1, event: 'import_reset', reason: 'import_reset', actor: 'import' }],
      settings: { language: 'en' },
    });
    expect(r.ok).toBe(true);
  });

  it('rejects an import_reset that lacks the exact structure', () => {
    const r = validateSnapshot({
      schemaVersion: 3,
      projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
      activeProjectId: 'p1',
      evidence: [ev], tasks: [], research: [], newsItems: [],
      verificationLogs: [{ id: 'l1', evidenceId: 'e1', from: 'VERIFIED', to: 'PENDING_VERIFICATION', timestamp: 1, event: 'import_reset' }],
      settings: { language: 'en' },
    });
    expect(r.ok).toBe(false);
  });
});

describe('D10 — a second import cycle still works', () => {
  const state = {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
    activeProjectId: 'p1',
    evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'VERIFIED', evidenceRef: 'r' }],
    tasks: [], research: [], newsItems: [],
    verificationLogs: [],
    settings: { language: 'en' },
  };

  it('export -> import -> export -> import keeps succeeding', () => {
    const first = prepareImport(JSON.stringify(state));
    expect(first.ok).toBe(true);
    expect(first.state.verificationLogs.some((l) => l.event === 'import_reset')).toBe(true);

    const second = prepareImport(JSON.stringify(first.state));
    expect(second.ok).toBe(true);
    expect(second.state.evidence.filter((e) => e.state === 'VERIFIED')).toHaveLength(0);
  });
});

describe('D10 — repeated restore cycles keep working', () => {
  const base = {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Alpha', createdAt: 1 }],
    activeProjectId: 'p1',
    evidence: [{ id: 'e1', projectId: 'p1', title: 'A', state: 'VERIFIED', evidenceRef: 'r' }],
    tasks: [], research: [], newsItems: [],
    verificationLogs: [],
    settings: { language: 'en' },
  };

  it('export -> import -> re-verify -> export -> import -> re-verify -> export -> import', () => {
    const first = prepareImport(JSON.stringify(base));
    expect(first.ok).toBe(true);

    // the user verifies the record again
    const reverified = {
      ...first.state,
      evidence: [{ ...first.state.evidence[0], state: 'VERIFIED', evidenceRef: 'EVD-2' }],
    };

    const second = prepareImport(JSON.stringify(reverified));
    expect(second.ok).toBe(true);

    const reverifiedAgain = {
      ...second.state,
      evidence: [{ ...second.state.evidence[0], state: 'VERIFIED', evidenceRef: 'EVD-3' }],
    };
    const third = prepareImport(JSON.stringify(reverifiedAgain));
    expect(third.ok).toBe(true);
    // three resets over three cycles
    expect(third.state.verificationLogs.filter((l) => l.event === 'import_reset')).toHaveLength(3);

    // every reset got its own id
    const ids = third.state.verificationLogs.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
