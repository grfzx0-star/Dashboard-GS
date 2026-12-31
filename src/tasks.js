/**
 * Phase 2 — task lifecycle.
 *
 * Pure snapshot transforms: each returns the next snapshot, or null when the
 * task does not exist (so the caller's `mutate()` updater aborts without
 * writing anything). No DOM, no storage access.
 */

function mapTask(snapshot, taskId, change) {
  if (!snapshot || !Array.isArray(snapshot.tasks)) return null;
  let found = false;
  const tasks = snapshot.tasks.map((task) => {
    if (task && task.id === taskId) {
      found = true;
      return change(task);
    }
    return task;
  });
  return found ? { ...snapshot, tasks } : null;
}

/** Flips `done`. */
export function toggleTask(snapshot, taskId) {
  return mapTask(snapshot, taskId, (task) => ({ ...task, done: !task.done }));
}

/** Renames a task. An empty title aborts the change. */
export function renameTask(snapshot, taskId, title) {
  const next = typeof title === 'string' ? title.trim() : '';
  if (!next) return null;
  return mapTask(snapshot, taskId, (task) => ({ ...task, title: next }));
}

/** Removes a task. */
export function deleteTask(snapshot, taskId) {
  if (!snapshot || !Array.isArray(snapshot.tasks)) return null;
  const tasks = snapshot.tasks.filter((task) => !(task && task.id === taskId));
  if (tasks.length === snapshot.tasks.length) return null;
  return { ...snapshot, tasks };
}

/** Counts of done / open tasks for one project (used by the tab header). */
export function taskProgress(snapshot, projectId) {
  const tasks = (snapshot && Array.isArray(snapshot.tasks) ? snapshot.tasks : [])
    .filter((task) => task && task.projectId === projectId);
  const done = tasks.filter((task) => task.done === true).length;
  return { total: tasks.length, done, open: tasks.length - done };
}
