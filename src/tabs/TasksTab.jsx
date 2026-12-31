import { useState } from 'react';
import { filterByProject } from '../db.js';
import { newId } from '../utils.js';

export function TasksTab({ snapshot, t, commit, setError, activeProject }) {
  const [draft, setDraft] = useState('');

  function addTask() {
    if (!activeProject) {
      setError(t('noProject'));
      return;
    }
    const text = draft.trim();
    if (!text) return;
    commit({
      ...snapshot,
      tasks: [
        ...snapshot.tasks,
        { id: newId(), projectId: activeProject.id, title: text, done: false },
      ],
    });
    setDraft('');
  }

  return (
    <section className="card">
      <h2>{t('tasks')}</h2>
      <div className="row">
        <label className="sr-only" htmlFor="new-task">{t('tasks')}</label>
        <input id="new-task" value={draft} placeholder={t('tasks')} onChange={(e) => setDraft(e.target.value)} />
        <button className="btn" type="button" onClick={addTask}>
          {t('add')}
        </button>
      </div>
      <ul className="list" style={{ marginTop: 12 }}>
        {filterByProject(snapshot.tasks, snapshot.activeProjectId).map((task) => (
          <li className="list-item" key={task.id}><span>{task.title}</span></li>
        ))}
      </ul>
    </section>
  );
}
