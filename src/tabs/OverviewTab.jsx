import { StatCard } from '../ui/badges.jsx';

export function OverviewTab({ snapshot, t }) {
  return (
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
  );
}
