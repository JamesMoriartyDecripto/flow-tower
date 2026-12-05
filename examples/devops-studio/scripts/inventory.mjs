// Walks the target repos (read only) and writes facts.json. Never installs, builds or runs anything from them.
import { readdirSync, lstatSync, statSync, readFileSync, existsSync, writeFileSync, realpathSync } from 'node:fs';
import { join, basename, resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseGithubWorkflow, parseGitlabCi } from './detect-ci.mjs';
import { parseOtherCi } from './detect-ci-other.mjs';
import { scanSource } from './detect-code.mjs';
import { podSecurity, shellEntrypoints } from './detect-container.mjs';
import { detectHealth } from './detect-health.mjs';
import { ECOSYSTEMS, isTestPath } from './ecosystems.mjs';
import { detectPlatform } from './detect-platform.mjs';
import * as files from './detect-files.mjs';
import { parsePm2, parseSystemdUnit, runtimeVersions, deployFiles } from './detect-runtime.mjs';

const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', '.venv', 'target', '.terraform']);
const SOURCE_EXT = new Set(ECOSYSTEMS.flatMap((e) => e.sources));
const SCHEMA_RE = /(^|\/)(prisma\/schema\.prisma|[^/]+\.schema\.json|models\/[^/]+)$/;

const firstWord = (text, words) => words.find((w) => text.toLowerCase().includes(w)) ?? null;

function planFlag(text, feature) {
  if (!text.toLowerCase().includes(feature)) return null;
  return !new RegExp(`no ${feature}`, 'i').test(text);
}

export function parseContext(md) {
  const ctx = { stage: null, deploy: null, artifact: null, plan: { protection: null, environments: null, codeScanning: null }, roles: {} };
  for (const m of (md ?? '').matchAll(/^\s*- \*\*([^*]+)\*\*:\s*(.*)$/gm)) {
    const [, key, text] = m;
    if (key === 'Stage') ctx.stage = firstWord(text, ['pre-production', 'prototype', 'production']);
    else if (key === 'Deploy model') ctx.deploy = firstWord(text, ['manual', 'pipeline']);
    else if (key === 'Artifact') ctx.artifact = firstWord(text, ['commit', 'image', 'package']);
    else if (key === 'Code host plan') {
      // An enterprise plan has every feature unless the text names one it lacks.
      const flag = (feature) => (/enterprise/i.test(text) ? !new RegExp(`no ${feature}`, 'i').test(text) : planFlag(text, feature));
      // The plan is the word right after "GitHub"; "a team of three" is not a plan.
      const tier = /enterprise/i.test(text) ? 'enterprise' : /\bgithub\s+(team|pro|free)\b/i.exec(text)?.[1].toLowerCase() ?? null;
      ctx.plan = {
        protection: flag('branch protection'),
        environments: flag('environment reviewers'),
        codeScanning: flag('code scanning'),
      };
      // A named GitHub plan sets the flags from CD-PIPELINE's table; an explicit "no <feature>" still wins.
      if (tier && /github/i.test(text) && (/\bprivate\b/i.test(text) || /enterprise/i.test(text) || /\bpublic\b/i.test(text))) {
        const pub = /\bpublic\b/i.test(text) && !/\bprivate\b/i.test(text);
        const scan = /code security|advanced security/i.test(text) ? true : null;
        const table = pub ? { protection: true, environments: true, codeScanning: true } : {
          free: { protection: false, environments: false, codeScanning: false },
          pro: { protection: true, environments: false, codeScanning: false },
          team: { protection: true, environments: false, codeScanning: scan },
          enterprise: { protection: true, environments: true, codeScanning: scan },
        }[tier];
        const named = { protection: 'branch protection', environments: 'environment reviewers', codeScanning: 'code scanning' };
        for (const k of Object.keys(table)) ctx.plan[k] = new RegExp(`no ${named[k]}`, 'i').test(text) ? false : table[k];
      }
    } else if (key === 'Repos and roles') {
      for (const r of text.matchAll(/`([^`]+)`\s*\(([^)]*)\)/g)) ctx.roles[r[1]] = r[2].split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  // The Tier label carries a parenthesised note before the colon, so the generic bullet regex misses it.
  const tier = /^\s*- \*\*Tier\*\*[^:\n]*:\s*(\d)/m.exec(md ?? '');
  ctx.tier = tier && Number(tier[1]) <= 3 ? Number(tier[1]) : null;
  const profile = /^\s*- \*\*Profile\*\*:(.*(?:\n\s+- .*)*)/m.exec(md ?? '');
  ctx.profile = {};
  for (const part of (profile?.[1] ?? '').replace(/\n\s+- /g, ' · ').split(' · ')) {
    const i = part.indexOf(':');
    if (i > 0) ctx.profile[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return ctx;
}

function walk(root, rel = '') {
  const out = [];
  for (const name of readdirSync(join(root, rel))) {
    const relPath = rel ? `${rel}/${name}` : name;
    const st = lstatSync(join(root, relPath));
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name)) out.push(...walk(root, relPath));
    } else if (st.isFile()) out.push(relPath);
  }
  return out;
}

function headCommit(dir) {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

// A shallow clone hides older commits, so a clean secret scan of it proves less.
function historyDepth(dir) {
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    return { commits: Number(git('rev-list', '--count', 'HEAD')), shallow: git('rev-parse', '--is-shallow-repository') === 'true' };
  } catch {
    return null;
  }
}

// Servers that drain on SIGTERM by default: dependency name (or csproj SDK) and the manifest or Dockerfile that names it.
const DRAINING_SERVERS = [
  { re: /(^|[^\w-])(uvicorn|gunicorn|hypercorn|granian|puma)($|[^\w-])/, file: /(^|\/)(pyproject\.toml|requirements[^/]*\.txt|Pipfile|Gemfile|Dockerfile[^/]*|[^/]*\.Dockerfile)$/ },
  // fastapi[standard] serves with uvicorn; a Dockerfile counts only through `fastapi run` in CMD/ENTRYPOINT.
  { re: /fastapi(\[standard\]|\s+run\b)/, file: /(^|\/)(pyproject\.toml|requirements[^/]*\.txt|Pipfile|Dockerfile[^/]*|[^/]*\.Dockerfile)$/ },
  // Phoenix drains requests on shutdown (Cowboy drainer or Bandit).
  { re: /:phoenix\b/, file: /(^|\/)mix\.exs$/ },
  { re: /spring-boot/, file: /(^|\/)(pom\.xml|build\.gradle(\.kts)?|Dockerfile[^/]*|[^/]*\.Dockerfile)$/ },
  { re: /Microsoft\.NET\.Sdk\.Web/, file: /\.csproj$/ },
];

function serverShutdown(relPaths, read) {
  const out = [];
  for (const p of relPaths) {
    const isDocker = /(^|\/)(Dockerfile[^/]*|[^/]*\.Dockerfile)$/.test(p);
    for (const s of DRAINING_SERVERS) {
      if (!s.file.test(p)) continue;
      const lines = (read(p) ?? '').split('\n');
      // In a Dockerfile only the command that starts the server counts, not a pip install line.
      const i = lines.findIndex((l) => s.re.test(l) && (!isDocker || /^\s*(CMD|ENTRYPOINT)\b/i.test(l)));
      if (i >= 0) { out.push({ path: p, line: i + 1, via: 'server' }); break; }
    }
  }
  return out;
}

const sha = (text) => createHash('sha256').update(text).digest('hex');
const first = (arr) => arr[0] ?? null;

export function inventoryRepo(dir) {
  const root = resolve(dir);
  const relPaths = walk(root);
  const cache = new Map();
  const walked = new Set(relPaths);
  const realRoot = realpathSync(root);
  // Each file is read once, on first use; files outside the symlink-free walk or resolving outside the root count as absent.
  const read = (p) => {
    if (!cache.has(p)) {
      let text = null;
      try {
        // Large files (lockfiles) are listed for their existence only; their content is never needed.
        if (walked.has(p) && statSync(join(root, p)).size <= 1024 * 1024 && realpathSync(join(root, p)).startsWith(realRoot + sep)) text = readFileSync(join(root, p), 'utf8');
      } catch { /* absent */ }
      cache.set(p, text);
    }
    return cache.get(p);
  };
  const gitignore = read('.gitignore') ?? '';
  const manifests = files.manifests(relPaths, read);
  const iac = files.iac(relPaths, read);
  const dockerfiles = files.dockerfiles(relPaths, read);

  const languages = {};
  const scans = [];
  for (const p of relPaths) {
    const ext = p.split('.').pop();
    if (ext === 'prisma') {
      // Schemas carry index facts only; no other code fact is read from them.
      scans.push({ ...scanSource(p, '', { isTest: true }), indexes: scanSource(p, read(p) ?? '', { isTest: true }).indexes });
      continue;
    }
    if (!SOURCE_EXT.has(ext)) continue;
    languages[ext] = (languages[ext] ?? 0) + 1;
    const isTest = isTestPath(p);
    // Test files must not decide checks: only production sources are scanned.
    if (!isTest) scans.push(scanSource(p, read(p) ?? '', { isTest }));
  }
  const all = (key) => scans.flatMap((s) => s[key]);

  const ci = relPaths.flatMap((p) => {
    if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(p)) return [parseGithubWorkflow(p, read(p) ?? '', read)];
    if (p === '.gitlab-ci.yml') return [parseGitlabCi(p, read(p) ?? '', read)];
    return parseOtherCi(p, read(p) ?? '', read) ?? [];
  });
  const supervisor = relPaths.flatMap((p) => {
    if (/(^|\/)ecosystem\.config\.(c?js|json)$/.test(p)) return parsePm2(p, read(p) ?? '');
    if (p.endsWith('.service')) return [parseSystemdUnit(p, read(p) ?? '')];
    return [];
  });
  const bots = files.updateBots(relPaths, read);
  const roles = files.guessRoles({ relPaths, read, manifests, iac });
  const mongoUris = all('uris');
  const extraHealth = detectHealth(relPaths, read);
  const mcpScopes = first(all('mcpDefaultScopes'));
  // A compose stack built for tests (docker-compose.test.yml) with a database is an integration setup.
  const testCompose = relPaths.filter((p) => /(^|\/)(docker-compose.*|compose)\.ya?ml$/.test(p) && (isTestPath(p) || /test/i.test(basename(p))) && /image:\s*['"]?(?:[\w./-]*\/)?(postgres|mysql|mariadb|mongo|redis)\b/.test(read(p) ?? ''));

  const facts = {
    name: basename(root),
    root,
    commit: headCommit(root),
    roles,
    languages,
    manifests,
    dockerfiles,
    podSecurity: podSecurity(relPaths, read),
    shellEntrypoints: shellEntrypoints(dockerfiles, read),
    history: historyDepth(root),
    iac,
    ci,
    // walk() skips symlinks, so a symlinked lockfile is not in the set.
    ci_lockfile: walked.has('.github/workflows/actions.lock'),
    supervisor,
    runtime: runtimeVersions(read, relPaths),
    tests: {
      suites: files.testSuites(relPaths, read),
      integration: { testcontainers: false, services: ci.some((c) => c.services.length > 0) || testCompose.length > 0, evidence: testCompose },
    },
    openapi: files.openapi(relPaths, read),
    env_files: files.envFiles(relPaths, gitignore),
    update_bots: bots.active,
    update_bots_disabled: bots.disabled,
    load_tests: files.loadTests(relPaths, read),
    migrations: files.migrationsInfo(relPaths, gitignore, read),
    deploy: deployFiles(relPaths, read),
    platform: detectPlatform(relPaths.map((path) => ({ path, read: () => read(path) }))),
    mongo: {
      drivers: manifests.length ? ['mongodb', 'mongoose'].filter((d) => read('package.json')?.includes(`"${d}"`)) : [],
      uris: mongoUris,
      indexes: all('indexes'),
      transactions: all('transactions'),
      writeConcern: all('writeConcern'),
      schemas: relPaths.filter((p) => SCHEMA_RE.test(p)).map((p) => ({ path: p, sha256: sha(read(p) ?? '') })),
    },
    health: [...all('health'), ...extraHealth.health],
    platformChecks: extraHealth.platformChecks,
    config: { hardcoded: all('hardcoded'), envReads: all('envReads'), bootCheck: first(all('bootCheck')) },
    logging: { libs: files.loggingLibs(relPaths, read), requestId: first(all('requestId')), redaction: first(all('redaction')) },
    security: { rateLimits: all('rateLimits'), credentialLookups: all('credentialLookups') },
    shutdown: [...all('shutdown'), ...serverShutdown(relPaths, read)],
    mcp: { defaultScopes: mcpScopes, transportAuth: first(all('mcpTransportAuth')), audit: first(all('mcpAudit')) },
    protection: null,
    scanners: {},
  };
  // Hosts feed map.links only; non-enumerable keeps them out of facts.json.
  Object.defineProperty(facts, 'hosts', { value: all('hosts') });
  return facts;
}

export function inventory(dirs, context) {
  const repos = dirs.map(inventoryRepo);
  for (const r of repos) {
    // The form must not erase a guessed MCP server: DOP41 applies to what the code is.
    r.guessedRoles = r.roles;
    if (context.roles[r.name]) r.roles = files.withImplied(context.roles[r.name]);
    if (!r.roles.includes('mcp-server') && !r.guessedRoles.includes('mcp-server')) r.mcp = null;
  }
  const links = [];
  for (const from of repos) {
    for (const to of repos) {
      if (from !== to && from.hosts.some((h) => h.includes(to.name))) {
        links.push({ from: from.name, to: to.name, via: 'http', path: '', line: 0 });
      }
    }
  }
  const byBase = new Map();
  for (const r of repos) {
    for (const s of r.mongo.schemas) {
      const key = s.path.split('/').pop();
      if (!byBase.has(key)) byBase.set(key, []);
      byBase.get(key).push({ repo: r.name, ...s });
    }
  }
  const sharedSchemas = [...byBase.values()]
    .filter((g) => new Set(g.map((x) => x.repo)).size >= 2)
    .map((g) => ({ repos: g.map((x) => x.repo), paths: g.map((x) => x.path), identical: new Set(g.map((x) => x.sha256)).size === 1 }));
  return { version: 2, generated: new Date().toISOString(), context, repos, map: { links, sharedSchemas } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (flag) => {
    const i = args.indexOf(flag);
    return i < 0 ? null : args.splice(i, 2)[1];
  };
  const ctxPath = opt('--context');
  const outPath = opt('--out');
  const missing = args.find((d) => !existsSync(d));
  if (!args.length || missing) {
    console.error(missing ? `directory not found: ${missing}` : 'usage: inventory.mjs <repo-dir>... [--context context.md] [--out facts.json]');
    process.exit(1);
  }
  const ctx = parseContext(ctxPath && existsSync(ctxPath) ? readFileSync(ctxPath, 'utf8') : '');
  const json = JSON.stringify(inventory(args, ctx), null, 2);
  if (outPath) writeFileSync(outPath, json + '\n');
  else console.log(json);
}
