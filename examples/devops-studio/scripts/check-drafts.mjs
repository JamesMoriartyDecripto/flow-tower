#!/usr/bin/env node
// The gate before a drafted runbook or deploy script reaches a reviewer: a reference to a file
// no repo or draft has, and shell steps that fail when the same deploy runs a second time. For each
// repo a shell draft names, it also checks a devDependency tool run after an install that omits dev
// dependencies, a git-ignored build output started without npm run build, and a Prisma schema whose
// generators are not all generated.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 1024 * 1024;
// The lookbehind keeps URLs, absolute paths and variables (${BASE}/x) out of the match.
const REFERENCE = /(?<![A-Za-z0-9/$~}.-])([A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+)/g;
const SHELL_SHEBANG = /^#!.*\b(ba)?sh\b/;
// Steps that leave a folder behind; a clone into that folder only works after one of them clears it.
const FOLDER_GUARD = /rm -rf|\[\[? -d|test -d/;
// Installs and npx calls, in the order a shell runs them; npx takes the bin name it is given.
const COMMAND = /npm (?:ci|install)\b[^&;|]*|npx \S+/g;
const INSTALL = /\bnpm (?:ci|install)\b/;
const OMIT_DEV = /--omit=dev|--production/;
const RUN_BUILD = /\bnpm run build\b/;
const PRISMA_GENERATE = /\bprisma generate\b/;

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

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Repos with a package.json, read once per run; a missing .gitignore ignores nothing.
function readRepos(workspaceDir) {
  return dirNames(workspaceDir).flatMap((name) => {
    const dir = join(workspaceDir, name);
    if (!existsSync(join(dir, 'package.json'))) return [];
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const gitignore = existsSync(join(dir, '.gitignore')) ? readFileSync(join(dir, '.gitignore'), 'utf8') : '';
    const ignored = new Set(gitignore.split('\n').map((l) => l.trim().replace(/^\//, '').replace(/\/$/, '')));
    const prisma = join(dir, 'prisma');
    const schemas = existsSync(prisma)
      ? readdirSync(prisma)
          .filter((f) => f.endsWith('.prisma'))
          .map((file) => {
            const text = readFileSync(join(prisma, file), 'utf8');
            return { file, generators: [...text.matchAll(/^generator ([\w-]+) \{/gm)].map((m) => m[1]) };
          })
          .filter((s) => s.generators.length > 0)
      : [];
    return [{ name, pkg, ignored, schemas }];
  });
}

// A repo is named when its folder or package.json name appears as a whole word of the draft.
function namesRepo(text, repo) {
  return [repo.name, repo.pkg.name].some(
    (id) => id && new RegExp(`(?<![\\w-])${escapeRegExp(id)}(?![\\w-])`).test(text),
  );
}

// Gaps of one shell draft against one repo it names; line 0 marks a gap of the whole draft.
function repoGaps(rel, lines, repo) {
  const text = lines.join('\n');
  const out = [];
  const add = (line, msg) => out.push({ rel, line, msg });
  const devDeps = Object.keys(repo.pkg.devDependencies ?? {});
  // A devDependency is gone after an install with --omit=dev; the flag follows the latest install.
  let omitDev = false;
  lines.forEach((line, i) => {
    for (const [cmd] of line.matchAll(COMMAND)) {
      if (!cmd.startsWith('npx ')) {
        omitDev = OMIT_DEV.test(cmd);
        continue;
      }
      const bin = cmd.slice(4);
      // tsc ships in the typescript package.
      const dev = devDeps.find((d) => d === bin || d === (bin === 'tsc' ? 'typescript' : bin));
      if (omitDev && dev) add(i + 1, `npx ${bin} after an install without devDependencies: ${dev} is a devDependency of ${repo.name}`);
    }
  });
  // git ignores the build output folder, so a service that starts from it needs npm run build.
  const startPath = (repo.pkg.scripts?.start ?? '').split(/\s+/).find((t) => t.includes('/'));
  const entry = repo.pkg.main ?? startPath;
  const folder = entry?.includes('/') ? entry.split('/')[0] : undefined;
  if (repo.pkg.scripts?.build && repo.ignored.has(folder) && INSTALL.test(text) && !RUN_BUILD.test(text)) {
    add(0, `${repo.name} starts from ${folder}/, which git ignores, and the draft never runs npm run build`);
  }
  const schema = repo.schemas.find((s) => s.file === 'schema.prisma');
  const generate = lines.flatMap((line, i) => (PRISMA_GENERATE.test(line) ? [{ line, n: i + 1 }] : []));
  // With several generators, prisma generate runs them all unless the draft names one.
  if (schema?.generators.length > 1 && !generate.some((g) => g.line.includes('--generator'))) {
    for (const { n } of generate) {
      add(n, `prisma generate runs every generator of ${repo.name}/prisma/schema.prisma (${schema.generators.join(', ')}): name the one the service needs with --generator`);
    }
  }
  if (generate.length === 0) return out;
  for (const s of repo.schemas.filter((s) => s.file !== 'schema.prisma')) {
    if (!generate.some(({ line }) => line.includes('--schema') && line.includes(s.file))) {
      add(0, `${repo.name}/prisma/${s.file} is never generated`);
    }
  }
  return out;
}

/** One line per gap in the drafts, sorted by draft path then line; an empty array means no gap. */
export function draftGaps(draftsDir, workspaceDir) {
  const repos = readRepos(workspaceDir);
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
    if (shell) {
      const text = lines.join('\n');
      for (const repo of repos.filter((r) => namesRepo(text, r))) found.push(...repoGaps(rel, lines, repo));
    }
  }
  // A gap with line 0 concerns the whole draft, so it has no line number.
  return found
    .sort((a, b) => a.rel.localeCompare(b.rel) || a.line - b.line)
    .map(({ rel, line, msg }) => (line === 0 ? `${rel}: ${msg}` : `${rel}:${line}: ${msg}`));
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
