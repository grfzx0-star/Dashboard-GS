import { useState } from 'react';
import { filterByProject } from '../db.js';
import { toggleTask, renameTask, deleteTask, taskProgress } from '../tasks.js';
import { newId } from '../utils.js';

export function TasksTab({ snapshot, t, mutate, setError, activeProject }) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(null);
  const [editText, setEditText] = useState('');

  const progress = taskProgress(snapshot, snapshot.activeProjectId);

  async function addTask() {
    if (!activeProject) {
      setError(t('noProject'));
      return;
    }
    const text = draft.trim();
    if (!text) return;
    const ok = await mutate((s) => ({
      ...s,
      tasks: [
        ...s.tasks,
        { id: newId(), projectId: activeProject.id, title: text, done: false },
      ],
    }));
    if (ok) setDraft('');
  }

  function startEdit(task) {
    setEditing(task.id);
    setEditText(task.title);
  }

  function saveEdit(taskId) {
    mutate((s) => renameTask(s, taskId, editText));
    setEditing(null);
    setEditText('');
  }

  return (
    <section className="card">
      <h2>{t('tasks')}</h2>
      <p className="notice">
        {progress.done} / {progress.total} {t('done')}
      </p>
      <div className="row">
        <label className="sr-only" htmlFor="new-task">{t('tasks')}</label>
        <input id="new-task" value={draft} placeholder={t('tasks')} onChange={(e) => setDraft(e.target.value)} />
        <button className="btn" type="button" onClick={addTask}>
          {t('add')}
        </button>
      </div>
      <ul className="list" style={{ marginTop: 12 }}>
        {filterByProject(snapshot.tasks, snapshot.activeProjectId).map((task) => (
          <li className="list-item" key={task.id}>
            <span className="row">
              <input
                type="checkbox"
                checked={task.done === true}
                aria-label={`${t('done')}: ${task.title}`}
                onChange={() => mutate((s) => toggleTask(s, task.id))}
              />
              {editing === task.id ? (
                <input
                  value={editText}
                  aria-label={t('edit')}
                  onChange={(e) => setEditText(e.target.value)}
                />
              ) : (
                <span style={{ textDecoration: task.done ? 'line-through' : 'none' }}>
                  {task.title}
                </span>
              )}
            </span>
            <span className="row">
              {editing === task.id ? (
                <>
                  <button className="btn tiny" type="button" onClick={() => saveEdit(task.id)}>
                    {t('save')}
                  </button>
                  <button
                    className="btn tiny secondary"
                    type="button"
                    onClick={() => { setEditing(null); setEditText(''); }}
                  >
                    {t('cancel')}
                  </button>
                </>
              ) : (
                <button className="btn tiny secondary" type="button" onClick={() => startEdit(task)}>
                  {t('edit')}
                </button>
              )}
              <button
                className="btn tiny secondary"
                type="button"
                onClick={() => mutate((s) => deleteTask(s, task.id))}
              >
                {t('delete')}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
