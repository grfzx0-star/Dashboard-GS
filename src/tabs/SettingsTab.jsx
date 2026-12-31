import { StatCard } from '../ui/badges.jsx';

export function SettingsTab({ snapshot, t, lang }) {
  return (
    <section className="card">
      <h2>{t('settings')}</h2>
      <p className="notice">{t('projectIsolationNote')}</p>
      <ul className="list">
        <StatCard label={t('language')} value={lang} />
        <StatCard label="schemaVersion" value={snapshot.schemaVersion} />
        <StatCard label={t('verification')} value={snapshot.verificationLogs.length} />
      </ul>
    </section>
  );
}
