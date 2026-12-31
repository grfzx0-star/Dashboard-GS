import { describe, it, expect } from 'vitest';
import { toggleTask, renameTask, deleteTask, taskProgress } from './tasks.js';

const base = () => ({
  schemaVersion: 3,
  projects: [{ id: 'p1', name: 'A' }],
  activeProjectId: 'p1',
  tasks: [
    { id: 't1', projectId: 'p1', title: 'One', done: false },
    { id: 't2', projectId: 'p1', title: 'Two', done: true },
    { id: 't3', projectId: 'p2', title: 'Other', done: false },
  ],
  evidence: [], research: [], newsItems: [], verificationLogs: [],
  settings: { language: 'en' },
});

describe('task lifecycle — toggle', () => {
  it('flips done from false to true and back', () => {
    const a = toggleTask(base(), 't1');
    expect(a.tasks.find((t) => t.id === 't1').done).toBe(true);
    const b = toggleTask(a, 't1');
    expect(b.tasks.find((t) => t.id === 't1').done).toBe(false);
  });

  it('does not mutate the input snapshot', () => {
    const s = base();
    toggleTask(s, 't1');
    expect(s.tasks[0].done).toBe(false);
  });

  it('returns null for an unknown task', () => {
    expect(toggleTask(base(), 'nope')).toBeNull();
  });
});

describe('task lifecycle — rename', () => {
  it('renames and trims', () => {
    const s = renameTask(base(), 't1', '  Renamed  ');
    expect(s.tasks[0].title).toBe('Renamed');
  });

  it('an empty title aborts the change', () => {
    expect(renameTask(base(), 't1', '   ')).toBeNull();
    expect(renameTask(base(), 't1', '')).toBeNull();
    expect(renameTask(base(), 't1', null)).toBeNull();
  });

  it('returns null for an unknown task', () => {
    expect(renameTask(base(), 'ghost', 'X')).toBeNull();
  });
});

describe('task lifecycle — delete', () => {
  it('removes only the given task', () => {
    const s = deleteTask(base(), 't2');
    expect(s.tasks.map((t) => t.id)).toEqual(['t1', 't3']);
  });

  it('returns null when nothing was removed', () => {
    expect(deleteTask(base(), 'ghost')).toBeNull();
  });

  it('deleting the last task leaves an empty list', () => {
    let s = base();
    s = deleteTask(s, 't1');
    s = deleteTask(s, 't2');
    s = deleteTask(s, 't3');
    expect(s.tasks).toEqual([]);
  });
});

describe('task progress', () => {
  it('counts done and open tasks for one project only', () => {
    expect(taskProgress(base(), 'p1')).toEqual({ total: 2, done: 1, open: 1 });
    expect(taskProgress(base(), 'p2')).toEqual({ total: 1, done: 0, open: 1 });
    expect(taskProgress(base(), 'p9')).toEqual({ total: 0, done: 0, open: 0 });
  });

  it('tolerates a missing tasks array', () => {
    expect(taskProgress({}, 'p1')).toEqual({ total: 0, done: 0, open: 0 });
  });
});
