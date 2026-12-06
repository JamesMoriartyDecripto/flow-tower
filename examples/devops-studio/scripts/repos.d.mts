export interface ApiRepo {
  full_name: string;
  name: string;
  owner: { login: string };
  archived: boolean;
  created_at: string;
  pushed_at: string;
  default_branch: string;
}

export interface RepoState {
  status: 'cloned' | 'excluded' | 'missing';
  commit: string | null;
  reason: string | null;
}

export interface RepoEntry extends RepoState {
  fullName: string;
  name: string;
  owner: string;
  archived: boolean;
  createdAt: string;
  pushedAt: string;
  defaultBranch: string;
  related: boolean;
}

export interface Scope {
  date: string;
  owners: string[];
  repos: RepoEntry[];
}

/** Status of a repo from disk: cloned, excluded with a reason, or missing. */
export function repoStatus(entry: { name: string; fullName: string }, runDir: string, excludes: Record<string, string>): RepoState;

/** True for one plain path segment (no separators, not . or ..). */
export function safeName(name: string): boolean;

/** GET one API path through gh, all pages, parsed. */
export function gh(path: string): unknown;

/** Scope of the owners' repos plus related ones (raw API objects), sorted by fullName. */
export function buildScope(
  apiRepos: ApiRepo[],
  runDir: string,
  opts: { related?: ApiRepo[]; excludes?: Record<string, string>; date: string },
): Scope;
