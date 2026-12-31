import { useState } from 'react';
import {
  VERIFICATION_STATES,
  validateTransition,
  applyTransition,
  filterByProject,
} from '../db.js';
import { StateBadge } from '../ui/badges.jsx';
import { deleteEvidence, evidenceDeleteBlockers, updateEvidence } from '../evidence.js';
import { newId } from '../utils.js';

export function EvidenceTab({ snapshot, t, mutate, setError, activeProject }) {
  const [draft, setDraft] = useState('');
  const [draftRef, setDraftRef] = useState('');
  const [editing, setEditing] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editRef, setEditRef] = useState('');

  async function addEvidence() {
    if (!activeProject) {
      setError(t('noProject'));
      return;
    }
    const text = draft.trim();
    if (!text) return;
    const ok = await mutate((s) => ({
      ...s,
      evidence: [
        ...s.evidence,
        { id: newId(), projectId: activeProject.id, title: text, state: 'PENDING_VERIFICATION', evidenceRef: draftRef.trim() },
      ],
    }));
    if (ok) {
      setDraft('');
      setDraftRef('');
    }
  }

  function transition(evidenceId, to) {
    mutate((s) => {
      const result = applyTransition(s, evidenceId, to, '', 'ui');
      if (!result.ok) {
        setError(result.reason);
        return null;
      }
      return result.state;
    });
  }

  function startEdit(item) {
    setEditing(item.id);
    setEditTitle(item.title);
    setEditRef(item.evidenceRef || '');
  }

  function saveEdit(id) {
    mutate((s) => updateEvidence(s, id, { title: editTitle, evidenceRef: editRef }));
    setEditing(null);
  }

  function removeEvidence(item) {
    const blockers = evidenceDeleteBlockers(snapshot, item.id);
    if (blockers.length > 0) {
      setError(blockers[0]);
      return;
    }
    mutate((s) => deleteEvidence(s, item.id));
  }

  return (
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
        <button className="btn" type="button" onClick={addEvidence}>
          {t('add')}
        </button>
      </div>
      <ul className="list" style={{ marginTop: 12 }}>
        {filterByProject(snapshot.evidence, snapshot.activeProjectId).map((e) => (
          <li className="list-item" key={e.id}>
            <span>
              {editing === e.id ? (
                <>
                  <input
                    value={editTitle}
                    aria-label={t('evidence')}
                    onChange={(ev) => setEditTitle(ev.target.value)}
                  />
                  <input
                    value={editRef}
                    aria-label={t('evidenceRef')}
                    onChange={(ev) => setEditRef(ev.target.value)}
                  />
                </>
              ) : (
                <>
                  {e.title}
                  <small className="mono" style={{ display: 'block' }}>
                    {e.evidenceRef || '—'}
                  </small>
                </>
              )}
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
              {editing === e.id ? (
                <>
                  <button className="btn tiny" type="button" onClick={() => saveEdit(e.id)}>
                    {t('save')}
                  </button>
                  <button className="btn tiny secondary" type="button" onClick={() => setEditing(null)}>
                    {t('cancel')}
                  </button>
                </>
              ) : (
                <button className="btn tiny secondary" type="button" onClick={() => startEdit(e)}>
                  {t('edit')}
                </button>
              )}
              <button
                className="btn tiny secondary"
                type="button"
                disabled={evidenceDeleteBlockers(snapshot, e.id).length > 0}
                title={evidenceDeleteBlockers(snapshot, e.id)[0] || undefined}
                onClick={() => removeEvidence(e)}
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
