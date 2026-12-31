import { useState } from 'react';
import { newId } from '../utils.js';

export function ProjectsTab({ snapshot, t, mutate }) {
  const [draft, setDraft] = useState('');

  async function addProject() {
    const name = draft.trim();
    if (!name) return;
    const project = { id: newId(), name, createdAt: Date.now() };
    const ok = await mutate((s) => ({
      ...s,
      projects: [...s.projects, project],
      activeProjectId: s.activeProjectId || project.id,
    }));
    if (ok) setDraft('');
  }

  return (
    <section className="card">
      <h2>{t('projects')}</h2>
      <div className="row">
        <label className="sr-only" htmlFor="new-project">{t('projectName')}</label>
        <input
          id="new-project"
          value={draft}
          placeholder={t('projectName')}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') addProject(); }}
        />
        <button className="btn" type="button" onClick={addProject}>{t('add')}</button>
      </div>
      <ul className="list" style={{ marginTop: 12 }}>
        {snapshot.projects.map((p) => (
          <li className="list-item" key={p.id}>
            <span>{p.name}</span>
            <span className="row">
              <span className="mono">{p.id.slice(0, 8)}</span>
              <button
                className="btn tiny secondary"
                type="button"
                onClick={() => mutate((s) => ({ ...s, activeProjectId: p.id }))}
              >
                {p.id === snapshot.activeProjectId ? '•' : t('save')}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
