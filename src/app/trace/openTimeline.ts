import type { Workspace } from '../../core/types';
import { towerPath } from '../graph';
import type { OpenedJob } from './opened';
import { belongs, towerFor, type Scope } from './scope';

/** Where a timeline file opens: over the tower on screen, over a tower found in the library, or alone. */
export type Placement = { kind: 'here' } | { kind: 'tower'; path: string[] } | { kind: 'alone' };

/** A file with no tower opens alone; a tower in the scope opens here before the library is searched. */
export function placeTimeline(
  file: OpenedJob,
  { workspace, repos, scope }: { workspace: Workspace | undefined; repos: Record<string, string>; scope: Scope },
): Placement {
  const tower = file.job.tower;
  if (!tower) return { kind: 'alone' };
  if (belongs(scope, tower)) return { kind: 'here' };
  if (!workspace) return { kind: 'alone' };
  const id = towerFor(workspace, repos, { tower, project: file.job.project ?? '' });
  const path = id && towerPath(workspace, id);
  return path ? { kind: 'tower', path } : { kind: 'alone' };
}
