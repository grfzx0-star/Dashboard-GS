import { useState } from 'react';
import { filterByProject } from '../db.js';
import { newId, safeHref } from '../utils.js';
import { validateResearchInput } from '../research.js';

export function ResearchTab({ snapshot, t, mutate, setError, activeProject }) {
  const [draft, setDraft] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftUrl, setDraftUrl] = useState('');

  async function addResearch() {
    if (!activeProject) {
      setError(t('noProject'));
      return;
    }
    const headline = draft.trim();
    if (!headline) return;
    const date = draftDate.trim();
    const url = draftUrl.trim();
    const check = validateResearchInput({ date, url });
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    let source = '';
    try {
      if (url) source = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      source = '';
    }
    const legacy = [date ? `[${date}]` : '', headline, source ? `Source: ${source}` : '', url]
      .filter(Boolean)
      .join(' — ');
    const ok = await mutate((s) => ({
      ...s,
      research: [
        ...s.research,
        {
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
        },
      ],
    }));
    if (ok) {
      setDraft('');
      setDraftDate('');
      setDraftUrl('');
    }
  }

  return (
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
        <button className="btn" type="button" onClick={addResearch}>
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
  );
}
