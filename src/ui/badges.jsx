/**
 * Small presentational pieces shared by the tabs.
 *
 * Styling comes from the existing `.badge` / `.list-item` classes in
 * `src/styles.css` — no new dependency and no physical CSS property, so the
 * RTL layout keeps inheriting from the `dir` attribute on `.app-shell`.
 */

/** A verification-state pill, e.g. `VERIFIED` or `DEMO_DATA`. */
export function StateBadge({ state, label }) {
  return <span className={`badge ${state}`}>{label}</span>;
}

/** One label/value row, used by the overview and settings cards. */
export function StatCard({ label, value }) {
  return (
    <li className="list-item">
      <span>{label}</span>
      <span className="mono">{value}</span>
    </li>
  );
}
