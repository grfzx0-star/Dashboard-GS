import { useEffect, useMemo, useRef, useState } from 'react';
import {
  VERIFICATION_STATES,
  validateTransition,
  applyTransition,
  filterByProject,
} from './db.js';
import { rowsToCSV } from './csv.js';
import { createT } from './i18n.js';
import { bindFileReader } from './importHandler.js';
import { useWorkspace } from './hooks/useWorkspace.js';
import { StatCard, StateBadge } from './ui/badges.jsx';
import { safeHref, newId, download } from './utils.js';

const TABS = ['overview', 'projects', 'evidence', 'tasks', 'research', 'aiNews', 'settings'];
const LANGUAGES = ['en', 'de', 'ar'];

export default function App() {
  const { snapshot, status, loadFailed, error, setError, commit } = useWorkspace();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [tab, setTab] = useState('overview');
  const [draft, setDraft] = useState('');
  const [draftRef, setDraftRef] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const fileRef = useRef(null);

  const lang = snapshot.settings.language;
  const t = useMemo(() => createT(lang), [lang]);
  const activeProject = snapshot.projects.find((p) => p.id === snapshot.activeProjectId) || null;

  useEffect(() => {
    const handler = () => setUpdateAvailable(true);
    window.addEventListener('sw-update-available', handler);
    return () => window.removeEventListener('sw-update-available', handler);
  }, []);

  function addProject() {
    const name = draft.trim();
    if (!name) return;
    const project = { id: newId(), name, createdAt: Date.now() };
    commit({
      ...snapshot,
      projects: [...snapshot.projects, project],
      activeProjectId: snapshot.activeProjectId || project.id,
    });
    setDraft('');
  }

  function addRecord(collection, build) {
    if (!activeProject) {
      setError(t('noProject'));
      return;
    }
    const text = draft.trim();
    if (!text) return;
    commit({ ...snapshot, [collection]: [...snapshot[collection], build(text)] });
    setDraft('');
  }

  function transition(evidenceId, to) {
    const result = applyTransition(snapshot, evidenceId, to, '', 'ui');
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    commit(result.state);
  }

  function addNews() {
    if (!activeProject) {
      setError(t('noProject'));
      return;
    }
    const title = draft.trim();
    if (!title) return;
    const url = draftUrl.trim();
    let source = '';
    try {
      if (url) source = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      source = '';
    }
    commit({
      ...snapshot,
      newsItems: [
        ...snapshot.newsItems,
        {
          id: newId(),
          projectId: activeProject.id,
          title,
          source,
          publishedAt: draftDate.trim(),
          summary: '',
          url,
          category: 'AI',
          verificationState: 'DEMO_DATA',
          evidenceRef: '',
        },
      ],
    });
    setDraft('');
    setDraftUrl('');
    setDraftDate('');
  }

  function setLanguage(language) {
    commit({ ...snapshot, settings: { ...snapshot.settings, language } });
  }

  function exportJson() {
    download('dashboard-gs-workspace.json', JSON.stringify(snapshot, null, 2), 'application/json');
  }

  function exportCsv() {
    const rows = [
      ['id', 'projectId', 'title', 'state', 'evidenceRef'],
      ...filterByProject(snapshot.evidence, snapshot.activeProjectId)
        .map((e) => [e.id, e.projectId, e.title, e.state, e.evidenceRef || '']),
    ];
    download('dashboard-gs-evidence.csv', '\uFEFF' + rowsToCSV(rows), 'text/csv;charset=utf-8;');
  }

  function importJson(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = bindFileReader(new FileReader(), { commit, setError });
    reader.readAsText(file);
    event.target.value = '';
  }

  return (
    <div className="app-shell" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <header className="app-header">
        <h1 className="app-title">
          {t('appTitle')}
          <small>
            {status === 'hydrating'
              ? t('loading')
              : activeProject ? activeProject.name : t('noProject')}
          </small>
        </h1>
        <div className="row">
          <label className="sr-only" htmlFor="lang">{t('language')}</label>
          <select id="lang" value={lang} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <button className="btn secondary" type="button" onClick={exportJson}>{t('exportJSON')}</button>
          <button className="btn secondary" type="button" onClick={exportCsv}>{t('exportCSV')}</button>
          <button className="btn secondary" type="button" onClick={() => fileRef.current && fileRef.current.click()}>
            {t('importJSON')}
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="sr-only" onChange={importJson} />
        </div>
      </header>

      <nav className="app-nav" role="tablist">
        {TABS.map((key) => (
          <button
            key={key}
            role="tab"
            type="button"
            className="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {t(key)}
          </button>
        ))}
      </nav>

      <main className="app-main">
        {updateAvailable ? (
          <p className="notice" role="status">
            A new version is available.{' '}
            <button
              className="btn tiny"
              type="button"
              onClick={() => {
                const waiting = window.__swWaiting;
                if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
                window.location.reload();
              }}
            >
              Reload
            </button>
          </p>
        ) : null}
        {error ? <p className="error" role="alert">{error}</p> : null}

        {tab === 'overview' ? (
          <section className="card">
            <h2>{t('overview')}</h2>
            <p className="notice">{t('projectIsolationNote')}</p>
            <ul className="list">
              <StatCard label={t('projects')} value={snapshot.projects.length} />
              <StatCard label={t('evidence')} value={snapshot.evidence.length} />
              <StatCard label={t('tasks')} value={snapshot.tasks.length} />
              <StatCard label={t('research')} value={snapshot.research.length} />
              <StatCard label={t('verification')} value={snapshot.verificationLogs.length} />
            </ul>
          </section>
        ) : null}

        {tab === 'projects' ? (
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
                      onClick={() => commit({ ...snapshot, activeProjectId: p.id })}
                    >
                      {p.id === snapshot.activeProjectId ? '•' : t('save')}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === 'evidence' ? (
          <section className="card">
            <h2>{t('evidence')}</h2>
            <p className="notice">
              {t('verification')}: {snapshot.verificationLogs.length}
            </p>
            <div className="row">
              <label className="sr-only" htmlFor="new-evidence">{t('evidence')}</label>
              <input
                id="new-evidence"
                value={draft}
                placeholder={t('evidence')}
                onChange={(e) => setDraft(e.target.value)}
              />
              <label className="sr-only" htmlFor="new-evidence-ref">{t('evidenceRef')}</label>
              <input
                id="new-evidence-ref"
                value={draftRef}
                placeholder={t('evidenceRef')}
                onChange={(e) => setDraftRef(e.target.value)}
              />
              <button
                className="btn"
                type="button"
                onClick={() => {
                  addRecord('evidence', (title) => ({
                    id: newId(),
                    projectId: activeProject.id,
                    title,
                    state: 'PENDING_VERIFICATION',
                    evidenceRef: draftRef.trim(),
                  }));
                  setDraftRef('');
                }}
              >
                {t('add')}
              </button>
            </div>
            <ul className="list" style={{ marginTop: 12 }}>
              {filterByProject(snapshot.evidence, snapshot.activeProjectId).map((e) => (
                <li className="list-item" key={e.id}>
                  <span>
                    {e.title}
                    <small className="mono" style={{ display: 'block' }}>
                      {e.evidenceRef || '—'}
                    </small>
                  </span>
                  <span className="row">
                    <StateBadge state={e.state} label={t(e.state)} />
                    {VERIFICATION_STATES.map((s) => {
                      const check = validateTransition(e, s);
                      return (
                        <button
                          key={s}
                          className="btn tiny secondary"
                          type="button"
                          disabled={!check.ok}
                          title={check.ok ? undefined : check.reason}
                          aria-label={check.ok ? undefined : `${t(s)} — ${check.reason}`}
                          onClick={() => transition(e.id, s)}
                        >
                          → {t(s)}
                        </button>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === 'tasks' ? (
          <section className="card">
            <h2>{t('tasks')}</h2>
            <div className="row">
              <label className="sr-only" htmlFor="new-task">{t('tasks')}</label>
              <input id="new-task" value={draft} placeholder={t('tasks')} onChange={(e) => setDraft(e.target.value)} />
              <button className="btn" type="button" onClick={() => addRecord('tasks', (title) => ({ id: newId(), projectId: activeProject.id, title, done: false }))}>
                {t('add')}
              </button>
            </div>
            <ul className="list" style={{ marginTop: 12 }}>
              {filterByProject(snapshot.tasks, snapshot.activeProjectId).map((task) => (
                <li className="list-item" key={task.id}><span>{task.title}</span></li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === 'research' ? (
          <section className="card">
            <h2>{t('research')}</h2>
            <div className="row">
              <label className="sr-only" htmlFor="new-research">{t('research')}</label>
              <input
                id="new-research"
                value={draft}
                placeholder={t('research')}
                onChange={(e) => setDraft(e.target.value)}
              />
              <label className="sr-only" htmlFor="new-research-date">date</label>
              <input
                id="new-research-date"
                value={draftDate}
                placeholder="YYYY-MM-DD"
                onChange={(e) => setDraftDate(e.target.value)}
              />
              <label className="sr-only" htmlFor="new-research-url">url</label>
              <input
                id="new-research-url"
                value={draftUrl}
                placeholder="https://…"
                onChange={(e) => setDraftUrl(e.target.value)}
              />
              <button
                className="btn"
                type="button"
                onClick={() => {
                  const headline = draft.trim();
                  if (!headline) return;
                  const date = draftDate.trim();
                  const url = draftUrl.trim();
                  let source = '';
                  try {
                    if (url) source = new URL(url).hostname.replace(/^www\./, '');
                  } catch {
                    source = '';
                  }
                  const legacy = [date ? `[${date}]` : '', headline, source ? `Source: ${source}` : '', url]
                    .filter(Boolean)
                    .join(' — ');
                  addRecord('research', () => ({
                    id: newId(),
                    projectId: activeProject.id,
                    kind: 'news',
                    headline,
                    date,
                    source,
                    url,
                    content: '',
                    createdAt: Date.now(),
                    title: legacy || headline,
                  }));
                  setDraftDate('');
                  setDraftUrl('');
                }}
              >
                {t('add')}
              </button>
            </div>
            <ul className="list" style={{ marginTop: 12 }}>
              {filterByProject(snapshot.research, snapshot.activeProjectId).map((item) => (
                <li className="list-item" key={item.id}>
                  <span>
                    {item.headline || item.title}
                    {item.headline ? (
                      <small className="mono" style={{ display: 'block' }}>
                        {[item.date, item.source].filter(Boolean).join(' · ')}
                        {item.url && safeHref(item.url) ? (
                          <>
                            {' · '}
                            <a href={safeHref(item.url)} target="_blank" rel="noopener noreferrer">
                              {item.source || item.url}
                            </a>
                          </>
                        ) : item.url ? (
                          <> · {item.url}</>
                        ) : null}
                      </small>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === 'aiNews' ? (
          <section className="card">
            <h2>{t('aiNews')}</h2>
            <div className="row">
              <label className="sr-only" htmlFor="new-news">{t('aiNews')}</label>
              <input
                id="new-news"
                value={draft}
                placeholder={t('aiNews')}
                onChange={(e) => setDraft(e.target.value)}
              />
              <label className="sr-only" htmlFor="new-news-date">date</label>
              <input
                id="new-news-date"
                value={draftDate}
                placeholder="YYYY-MM-DD"
                onChange={(e) => setDraftDate(e.target.value)}
              />
              <label className="sr-only" htmlFor="new-news-url">url</label>
              <input
                id="new-news-url"
                value={draftUrl}
                placeholder="https://…"
                onChange={(e) => setDraftUrl(e.target.value)}
              />
              <button className="btn" type="button" onClick={addNews}>
                {t('add')}
              </button>
            </div>
            <ul className="list" style={{ marginTop: 12 }}>
              {filterByProject(snapshot.newsItems, snapshot.activeProjectId).map((n) => (
                <li className="list-item" key={n.id}>
                  <span>
                    {n.title}
                    <small className="mono" style={{ display: 'block' }}>
                      {[n.publishedAt, n.source, n.category].filter(Boolean).join(' · ')}
                      {n.url && safeHref(n.url) ? (
                        <>
                          {' · '}
                          <a href={safeHref(n.url)} target="_blank" rel="noopener noreferrer">
                            {n.source || n.url}
                          </a>
                        </>
                      ) : null}
                    </small>
                  </span>
                  <StateBadge state={n.verificationState} label={t(n.verificationState)} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === 'settings' ? (
          <section className="card">
            <h2>{t('settings')}</h2>
            <p className="notice">{t('projectIsolationNote')}</p>
            <ul className="list">
              <StatCard label={t('language')} value={lang} />
              <StatCard label="schemaVersion" value={snapshot.schemaVersion} />
              <StatCard label={t('verification')} value={snapshot.verificationLogs.length} />
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
