import { useEffect, useMemo, useRef, useState } from 'react';
import { filterByProject } from './db.js';
import { rowsToCSV } from './csv.js';
import { createT } from './i18n.js';
import { applyStagedImport, bindStagingFileReader, checkImportSize, summarizeImport } from './importHandler.js';
import { StatCard } from './ui/badges.jsx';
import { useWorkspace } from './hooks/useWorkspace.js';
import { download } from './utils.js';
import { OverviewTab } from './tabs/OverviewTab.jsx';
import { ProjectsTab } from './tabs/ProjectsTab.jsx';
import { EvidenceTab } from './tabs/EvidenceTab.jsx';
import { TasksTab } from './tabs/TasksTab.jsx';
import { ResearchTab } from './tabs/ResearchTab.jsx';
import { AiNewsTab } from './tabs/AiNewsTab.jsx';
import { ReportsTab } from './tabs/ReportsTab.jsx';
import { SettingsTab } from './tabs/SettingsTab.jsx';

const TABS = ['overview', 'projects', 'evidence', 'tasks', 'research', 'aiNews', 'reports', 'settings'];
const LANGUAGES = ['en', 'de', 'ar'];

/** Maps a tab key to its component. Each tab owns its own draft state. */
const TAB_VIEWS = {
  overview: OverviewTab,
  projects: ProjectsTab,
  evidence: EvidenceTab,
  tasks: TasksTab,
  research: ResearchTab,
  aiNews: AiNewsTab,
  reports: ReportsTab,
  settings: SettingsTab,
};

export default function App() {
  const { snapshot, status, error, setError, commit, mutate } = useWorkspace();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [tab, setTab] = useState('overview');
  const [staged, setStaged] = useState(null);
  const [importMessage, setImportMessage] = useState('');
  const fileRef = useRef(null);

  const lang = snapshot.settings.language;
  const t = useMemo(() => createT(lang), [lang]);
  const activeProject = snapshot.projects.find((p) => p.id === snapshot.activeProjectId) || null;
  const View = TAB_VIEWS[tab];
  // Phase 0 UI layer: nothing is editable until IndexedDB has been read.
  const notReady = status !== 'ready';

  useEffect(() => {
    const handler = () => setUpdateAvailable(true);
    window.addEventListener('sw-update-available', handler);
    return () => window.removeEventListener('sw-update-available', handler);
  }, []);

  function setLanguage(language) {
    mutate((s) => ({ ...s, settings: { ...s.settings, language } }));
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
    setStaged(null); // a new attempt always drops a previous preview
    setImportMessage('');
    if (!file) return;
    event.target.value = '';

    // Size guard: refuse before the file is read into memory.
    const tooBig = checkImportSize(file);
    if (tooBig) {
      setError(tooBig);
      return;
    }

    setImportMessage('');
    const reader = bindStagingFileReader(new FileReader(), {
      setError,
      onStaged: (state) => setStaged({ state, summary: summarizeImport(state), baseRevision: typeof snapshot.revision === 'number' ? snapshot.revision : 0 }),
    });
    reader.readAsText(file);
  }

  async function confirmImport() {
    if (!staged) return;
    const ok = await applyStagedImport(staged.state, { commit, setError, expectedRevision: staged.baseRevision });
    if (ok) {
      setStaged(null);
      setImportMessage(t('importApplied'));
    }
  }

  function cancelImport() {
    setStaged(null);
    setImportMessage('');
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
          <select id="lang" value={lang} disabled={notReady} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
          <button className="btn secondary" type="button" disabled={notReady} onClick={exportJson}>{t('exportJSON')}</button>
          <button className="btn secondary" type="button" disabled={notReady} onClick={exportCsv}>{t('exportCSV')}</button>
          <button className="btn secondary" type="button" disabled={notReady} onClick={() => fileRef.current && fileRef.current.click()}>
            {t('importJSON')}
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="sr-only" disabled={notReady} onChange={importJson} />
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

        {importMessage ? <p className="notice" role="status">{importMessage}</p> : null}

        {staged ? (
          <section className="card" aria-label={t('importPreview')}>
            <h2>{t('importPreview')}</h2>
            <p className="notice">{t('importReplaceWarning')}</p>
            <ul className="list">
              <StatCard label={t('projects')} value={staged.summary.projects} />
              <StatCard label={t('evidence')} value={staged.summary.evidence} />
              <StatCard label={t('tasks')} value={staged.summary.tasks} />
              <StatCard label={t('research')} value={staged.summary.research} />
              <StatCard label={t('aiNews')} value={staged.summary.newsItems} />
              <StatCard label={t('verification')} value={staged.summary.verificationLogs} />
            </ul>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn" type="button" disabled={notReady} onClick={confirmImport}>
                {t('confirmImport')}
              </button>
              <button className="btn secondary" type="button" onClick={cancelImport}>
                {t('cancel')}
              </button>
            </div>
          </section>
        ) : null}

        {/* `disabled` on a fieldset disables every input and button inside it. */}
        <fieldset className="tab-panel" disabled={notReady}>
          <View
            snapshot={snapshot}
            t={t}
            lang={lang}
            commit={commit}
            mutate={mutate}
            setError={setError}
            activeProject={activeProject}
          />
        </fieldset>
      </main>
    </div>
  );
}
