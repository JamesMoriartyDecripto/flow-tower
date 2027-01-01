import { towerKey } from '../../core/trace-stage.ts';
import type { Workspace } from '../../core/types';

/** The tower on screen and the towers it is nested in (by name), and the folder name of its project. */
export interface Scope {
  names: string[];
  repo?: string;
}

export const NO_SCOPE: Scope = { names: [] };

/** The part of a job the scope reads: the tower it names, and the project folder it ran in. */
export interface ScopeJob {
  tower?: string | null;
  project?: string | null;
}

/** `stack` is the breadcrumb from a library project down to the tower on screen, as `towerPath` gives it. */
export function scopeOf(ws: Workspace, stack: string[], repos: Record<string, string>): Scope {
  const names = stack.flatMap((id) => ws.towers[id]?.name ?? []);
  return { names, repo: repos[stack[stack.length - 1]] };
}

export function belongs(scope: Scope, tower: string | null | undefined): boolean {
  if (!tower) return false;
  return scope.names.some((name) => towerKey(name) === towerKey(tower));
}

/** `own` runs in the open project (or in any project when the scope has no folder); `others` runs in another one. */
export function jobsFor<T extends ScopeJob>(jobs: T[], scope: Scope) {
  const own: T[] = [];
  const others: T[] = [];
  let unnamed = 0;
  for (const job of jobs) {
    if (!job.tower) unnamed++;
    if (!belongs(scope, job.tower)) continue;
    (scope.repo === undefined || scope.repo === job.project ? own : others).push(job);
  }
  return { own, others, unnamed };
}

/** The jobs the job select offers: this project's, another project's of this tower, and opened files of this tower. */
export function selectGroups<T extends ScopeJob, O extends { job: ScopeJob }>(jobs: T[], opened: O[], scope: Scope) {
  const { own, others } = jobsFor(jobs, scope);
  return { own, others, imported: opened.filter((o) => belongs(scope, o.job.tower)) };
}

interface Named extends ScopeJob {
  source: string;
  job?: string | null;
}

function isOpen(listed: Named, job: Named | undefined): boolean {
  return (
    job !== undefined &&
    listed.source === job.source &&
    (listed.project ?? null) === (job.project ?? null) &&
    (listed.job ?? null) === (job.job ?? null)
  );
}

/** The value the job select shows for `job`: its option when the select offers one, else '' (no option carries it). */
export function selectValue(jobs: Named[], opened: { job: Named }[], scope: Scope, job: Named | undefined): string {
  const listed = jobs.findIndex((j) => isOpen(j, job));
  if (listed >= 0 && belongs(scope, jobs[listed].tower)) return `listed:${listed}`;
  const openedAt = opened.findIndex((o) => o.job === job);
  if (openedAt >= 0 && belongs(scope, opened[openedAt].job.tower)) return `opened:${openedAt}`;
  return '';
}

/** The opened files whose tower is not in the scope. */
export function strayFiles<O extends { job: ScopeJob }>(opened: O[], scope: Scope): O[] {
  return opened.filter((o) => !belongs(scope, o.job.tower));
}

/** The tower a timeline file belongs to: same name, in the project of the same folder name first, else the first in library order. */
export function towerFor(
  ws: Workspace,
  repos: Record<string, string>,
  { tower, project }: { tower: string; project: string },
): string | undefined {
  const same = Object.values(ws.towers).filter((t) => towerKey(t.name) === towerKey(tower));
  return (same.find((t) => repos[t.id] === project) ?? same[0])?.id;
}
