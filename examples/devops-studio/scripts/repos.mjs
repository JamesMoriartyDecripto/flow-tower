#!/usr/bin/env node
// Lists every repo of an organization and blocks a run that leaves one neither cloned nor
// excluded with a reason: a hand-written repo list silently misses repos created later.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** HEAD of the git work tree at path, or null. */
function headOf(path) {
  if (!existsSync(path)) return null;
  try {
    return execFileSync('git', ['-C', path, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** True for one plain path segment: a name from a --from file must not climb out of the run folder. */
export function safeName(name) {
  return /^[A-Za-z0-9._-]+$/.test(name) && name !== '.' && name !== '..';
}

/** Status of one repo from disk: cloned wins over excluded, which wins over missing. */
export function repoStatus(entry, runDir, excludes) {
  if (!safeName(entry.name)) return { status: 'missing', commit: null, reason: 'unsafe name' };
  const commit = headOf(join(runDir, entry.name));
  if (commit) return { status: 'cloned', commit, reason: null };
  const reason = excludes[entry.fullName];
  if (typeof reason === 'string' && reason.trim() !== '') return { status: 'excluded', commit: null, reason };
  return { status: 'missing', commit: null, reason: null };
}

function toEntry(api, related, runDir, excludes) {
  const entry = {
    fullName: api.full_name, name: api.name, owner: api.owner.login, archived: api.archived,
    createdAt: api.created_at, pushedAt: api.pushed_at, defaultBranch: api.default_branch, related,
  };
  return { ...entry, ...repoStatus(entry, runDir, excludes) };
}

/** Scope from raw API repos (plus related ones), statuses computed from runDir. */
export function buildScope(apiRepos, runDir, { related = [], excludes = {}, date }) {
  const repos = [
    ...apiRepos.map((r) => toEntry(r, false, runDir, excludes)),
    ...related.map((r) => toEntry(r, true, runDir, excludes)),
  ].sort((a, b) => a.fullName.localeCompare(b.fullName));
  return { date, owners: [...new Set(apiRepos.map((r) => r.owner.login))].sort(), repos };
}

/** GET one API path, all pages, parsed. Shared with plan.mjs. */
export function gh(path) {
  const out = execFileSync('gh', ['api', '--paginate', path], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  // --paginate concatenates the JSON arrays of the pages: `][` joins them.
  return JSON.parse(out.replace(/\]\s*\[/g, ','));
}

function ownerRepos(owner) {
  try {
    return gh(`orgs/${owner}/repos?per_page=100`);
  } catch (e) {
    if (!/404/.test(`${e.stderr}${e.message}`)) throw e;
    return gh(`users/${owner}/repos?per_page=100`);
  }
}

function readExcludes(runDir) {
  const file = join(runDir, 'exclude.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

function table(scope) {
  const n = (s) => scope.repos.filter((r) => r.status === s).length;
  const lines = scope.repos.map((r) => `${r.status.padEnd(8)} ${r.fullName} ${r.commit?.slice(0, 7) ?? r.reason ?? '-'}`);
  lines.push(`repos: ${scope.repos.length}, cloned: ${n('cloned')}, excluded: ${n('excluded')}, missing: ${n('missing')}`);
  return lines.join('\n');
}

function usage() {
  console.error('usage: repos.mjs list <owner>... --run <dir> [--related <owner/name>]... [--from <file>]\n       repos.mjs check --run <dir>');
  process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const owners = [];
  const relatedNames = [];
  let runDir, from;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--run' || a === '--from' || a === '--related') {
      const v = rest[++i];
      if (v === undefined || v.startsWith('--')) usage();
      if (a === '--run') runDir = v; else if (a === '--from') from = v; else relatedNames.push(v);
    } else if (a.startsWith('--')) usage();
    else owners.push(a);
  }
  if (!runDir || (cmd !== 'list' && cmd !== 'check') || (cmd === 'list' && owners.length === 0)) usage();
  const scopeFile = join(runDir, 'scope.json');
  const excludes = readExcludes(runDir);
  let scope;
  if (cmd === 'list') {
    const all = from ? JSON.parse(readFileSync(from, 'utf8')) : null;
    const api = all ? all.filter((r) => owners.includes(r.owner.login)) : owners.flatMap(ownerRepos);
    const related = relatedNames.map((n) => (all ? all.find((r) => r.full_name === n) : gh(`repos/${n}`)));
    if (related.includes(undefined)) { console.error('related repo not found in --from file'); process.exit(1); }
    scope = buildScope(api, runDir, { related, excludes, date: new Date().toISOString().slice(0, 10) });
    scope.owners = owners;
  } else {
    const old = JSON.parse(readFileSync(scopeFile, 'utf8'));
    scope = { ...old, repos: old.repos.map((r) => ({ ...r, ...repoStatus(r, runDir, excludes) })) };
  }
  writeFileSync(scopeFile, JSON.stringify(scope, null, 2));
  console.log(table(scope));
  if (cmd === 'check' && scope.repos.some((r) => r.status === 'missing')) process.exit(1);
}
