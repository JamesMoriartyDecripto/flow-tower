#!/usr/bin/env node
// The gate before a drafted runbook or deploy script reaches a reviewer: a reference to a file
// no repo or draft has, and shell steps that fail when the same deploy runs a second time.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 1024 * 1024;
// The lookbehind keeps URLs, absolute paths and variables (${BASE}/x) out of the match.
const REFERENCE = /(?<![A-Za-z0-9/$~}.-])([A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+)/g;
const SHELL_SHEBANG = /^#!.*\b(ba)?sh\b/;
// Steps that leave a folder behind; a clone into that folder only works after one of them clears it.
const FOLDER_GUARD = /rm -rf|\[\[? -d|test -d/;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

// A repo folder a draft names may be absent; that means no folder, not an error.
function dirNames(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
}

/** One line per gap in the drafts, sorted by draft path then line; an empty array means no gap. */
export function draftGaps(draftsDir, workspaceDir) {
  const repoFolders = dirNames(workspaceDir);
  const namesByRepo = new Map();
  // A reference is only checked when its first segment is a folder of the repo, of its draft, or a repo.
  const names = (repo) => {
    if (!namesByRepo.has(repo)) {
      namesByRepo.set(repo, new Set([...dirNames(join(workspaceDir, repo)), ...dirNames(join(draftsDir, repo)), ...repoFolders]));
    }
    return namesByRepo.get(repo);
  };
  const found = [];
  for (const file of walk(draftsDir)) {
    const rel = relative(draftsDir, file);
    const [repo] = rel.split(sep);
    if (rel === repo || statSync(file).size > MAX_BYTES) continue;
    const buf = readFileSync(file);
    if (buf.includes(0)) continue;
    const lines = buf.toString('utf8').split('\n');
    const shell = file.endsWith('.sh') || SHELL_SHEBANG.test(lines[0]);
    lines.forEach((line, i) => {
      const at = (msg) => found.push({ rel, line: i + 1, msg });
      for (const [, p] of line.matchAll(REFERENCE)) {
        if (!names(repo).has(p.split('/')[0])) continue;
        const bases = [join(workspaceDir, repo, p), join(draftsDir, repo, p), join(workspaceDir, p), join(draftsDir, p)];
        const exists = bases.some((b) => existsSync(b) || existsSync(`${b}.md`) || existsSync(`${b}.sh`));
        if (!exists) at(`points to ${p}, which no repo and no draft has`);
      }
      if (shell && /\bgit clone\b/.test(line)) {
        const dest = line.trim().split(/\s+/).at(-1);
        if (!lines.slice(0, i).some((l) => FOLDER_GUARD.test(l) && l.includes(dest))) {
          at(`git clone into ${dest} fails when the script runs again`);
        }
      }
      // mkdir -p is the only form that succeeds when the folder is already there.
      if (shell && /\bmkdir\b/.test(line) && !/(^|\s)-\w*p\b/.test(line.slice(line.search(/\bmkdir\b/)))) {
        at('mkdir without -p fails when the folder exists');
      }
    });
  }
  return found
    .sort((a, b) => a.rel.localeCompare(b.rel) || a.line - b.line)
    .map(({ rel, line, msg }) => `${rel}:${line}: ${msg}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [draftsDir, workspaceDir, ...extra] = process.argv.slice(2);
  if (!workspaceDir || extra.length > 0) {
    console.error('usage: check-drafts.mjs <drafts dir> <workspace dir>');
    process.exit(2);
  }
  const gaps = draftGaps(draftsDir, workspaceDir);
  for (const gap of gaps) console.log(gap);
  console.log(gaps.length === 0 ? 'drafts ok' : `drafts: ${gaps.length} gaps`);
  process.exit(gaps.length === 0 ? 0 : 1);
}
