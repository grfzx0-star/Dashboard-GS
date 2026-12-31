import { useState } from 'react';
import { filterByProject } from '../db.js';
import { StateBadge } from '../ui/badges.jsx';
import { newId, safeHref } from '../utils.js';

export function AiNewsTab({ snapshot, t, mutate, setError, activeProject }) {
  const [draft, setDraft] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftUrl, setDraftUrl] = useState('');

  async function addNews() {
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
    const ok = await mutate((s) => ({
      ...s,
      newsItems: [
        ...s.newsItems,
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
    }));
    if (ok) {
      setDraft('');
      setDraftUrl('');
      setDraftDate('');
    }
  }

  return (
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
  );
}
