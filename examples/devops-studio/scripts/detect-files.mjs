// Facts from file names and manifests. Pure: callers pass the repo's relative paths and a reader.
import { dirname, basename, posix } from 'node:path';
import { ECOSYSTEMS, isTestPath } from './ecosystems.mjs';

const join = (dir, name) => (dir === '.' ? name : posix.join(dir, name));
const dirOf = (p) => dirname(p);
const json = (text) => {
  try { return JSON.parse(text ?? ''); } catch { return null; }
};
const lineOf = (text, re) => {
  const i = text.split('\n').findIndex((l) => re.test(l));
  return i < 0 ? 0 : i + 1;
};

// `*.csproj` matches by extension; every other manifest by basename.
const ecosystemOf = (p) => ECOSYSTEMS.find((e) => e.manifests.some((m) => (m.startsWith('*') ? p.endsWith(m.slice(1)) : m === basename(p))));

const codeLines = (text) => text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));

function countDeps(path, kind, text) {
  const base = basename(path);
  if (base === 'package.json' || base === 'composer.json') {
    const j = json(text) ?? {};
    const keys = base === 'package.json' ? ['dependencies', 'devDependencies'] : ['require', 'require-dev'];
    return keys.reduce((n, k) => n + Object.keys(j[k] ?? {}).length, 0);
  }
  if (base === 'requirements.txt') return codeLines(text).length;
  if (base === 'pyproject.toml') {
    // The list ends at the first `]` outside quotes: extras like "fastapi[standard]" hold one inside.
    const pep = /^dependencies\s*=\s*\[((?:"[^"]*"|'[^']*'|[^\]"'])*)\]/m.exec(text)?.[1] ?? '';
    const poetry = /^\[tool\.poetry\.dependencies\]\s*\n([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(text)?.[1] ?? '';
    const keys = poetry.split('\n').filter((l) => /^\s*[\w.-]+\s*=/.test(l) && !/^\s*python\s*=/.test(l));
    return (pep.match(/["'][^"']+["']/g) ?? []).length + keys.length;
  }
  if (base === 'go.mod') {
    let inBlock = false;
    return text.split('\n').filter((l) => {
      const t = l.replace(/\/\/.*/, '').trim();
      if (/^require\s*\($/.test(t)) { inBlock = true; return false; }
      if (inBlock && t === ')') { inBlock = false; return false; }
      return inBlock ? t !== '' : /^require\s+\S+\s+v/.test(t);
    }).length;
  }
  if (base.endsWith('.csproj')) return (text.match(/<PackageReference\b/g) ?? []).length;
  if (/^build\.gradle(\.kts)?$/.test(base)) return (text.match(/^\s*(?:implementation|api|compile)\b[ (]/gm) ?? []).length;
  return 0;
}

// Lockfiles that are optional: a missing one is a note, not a failure.
const lockNoteOf = (base) => (base.endsWith('.csproj') ? 'NuGet lock is optional' : /^build\.gradle/.test(base) ? 'no Gradle lockfile or dependency verification' : null);

// Maven has no lockfile: a pom whose versions are all fixed counts as locked, like pinned requirements.txt.
function pinnedOnly(path, text) {
  if (basename(path) === 'requirements.txt') {
    const lines = codeLines(text);
    return lines.length > 0 && lines.every((l) => l.includes('=='));
  }
  if (basename(path) === 'pom.xml') {
    const versions = [...text.matchAll(/<version>([^<]*)<\/version>/g)].map((m) => m[1]);
    return versions.length > 0 && versions.every((v) => !/[[(,$]/.test(v));
  }
  return false;
}

export function manifests(relPaths, read) {
  const set = new Set(relPaths);
  return relPaths.filter((p) => ecosystemOf(p)).map((p) => {
    const eco = ecosystemOf(p);
    const text = read(p) ?? '';
    // Workspaces keep one lockfile at the root, so walk up through every parent folder.
    const dirs = [];
    for (let d = dirOf(p); ; d = dirOf(d)) {
      dirs.push(d);
      if (d === '.') break;
    }
    let lockfile = dirs.flatMap((d) => eco.locks.map((l) => join(d, l))).find((l) => set.has(l)) ?? null;
    if (!lockfile && pinnedOnly(p, text)) lockfile = p;
    const lockNote = lockNoteOf(basename(p));
    return { path: p, kind: eco.id, dependencies: countDeps(p, eco.id, text), lockfile, ...(lockNote && { lockNote }) };
  });
}

export function dockerfiles(relPaths, read) {
  const isDocker = (b) => b === 'Dockerfile' || b.startsWith('Dockerfile.') || b.endsWith('.Dockerfile');
  return relPaths.filter((p) => isDocker(basename(p))).map((p) => {
    const lines = (read(p) ?? '').split('\n');
    const from = [];
    const names = new Set();
    const args = new Map();
    // Stage name -> the external image it ends up on, so a later FROM of a stage follows it.
    const stageBase = new Map();
    const stageUser = new Map();
    let curName = null;
    let base = null;
    let user = null;
    let userLine = null;
    let stages = 0;
    lines.forEach((l, i) => {
      const f = /^\s*FROM\s+(?:--\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/i.exec(l);
      if (f) {
        stages++;
        // Each stage starts with its base's user: a stage's final one, or unknown for an external image.
        if (curName) stageUser.set(curName, { user, userLine });
        curName = f[2] ?? null;
        if (f[2]) names.add(f[2]);
        const image = f[1];
        ({ user, userLine } = stageUser.get(image) ?? { user: null, userLine: null });
        base = stageBase.get(image) ?? image;
        if (f[2]) stageBase.set(f[2], base);
        if (names.has(image)) return; // a stage reference, not an image
        // Judge the tag on the image with its ARG defaults filled in; `image` keeps the text as written.
        const resolved = image.replace(/\$\{(\w+)(?::-([^}]*))?\}|\$(\w+)/g, (m, a, d, b) => args.get(a ?? b) ?? d ?? m);
        const tag = resolved.split('@')[0].split('/').pop().split(':')[1];
        const pinned = resolved.includes('$') ? 'arg' : resolved.includes('@sha256:') ? 'digest' : /\d/.test(tag ?? '') ? 'tag' : 'none';
        from.push({ image, line: i + 1, pinned });
      }
      const a = /^\s*ARG\s+(\w+)(?:=(\S*))?/i.exec(l);
      if (a) { if (a[2] === undefined) args.delete(a[1]); else args.set(a[1], a[2]); }
      const u = /^\s*USER\s+(\S+)/i.exec(l);
      if (u) { user = u[1].replace(/\$\{(\w+)(?::-([^}]*))?\}|\$(\w+)/g, (m, x, d, b) => args.get(x ?? b) ?? d ?? m); userLine = i + 1; }
    });
    // A test or dev image is not what ships, so runtime rules skip it.
    const test = /^(?:Dockerfile\.(.+)|(.+)\.Dockerfile)$/.exec(basename(p));
    // A FROM line cannot show the user: a non-official base may set its own USER.
    const official = (i) => !i.includes('/') || /^(library\/|docker\.io\/library\/|mcr\.microsoft\.com\/|gcr\.io\/distroless\/|cgr\.dev\/chainguard\/)/.test(i);
    return { path: p, from, user, userLine, stages, inherits: base && !official(base) ? base : null, test: /^(test|e2e|playwright|cypress|ci|dev)$/.test(test?.[1] ?? test?.[2] ?? '') };
  });
}

export function iac(relPaths, read) {
  const out = [];
  const set = new Set(relPaths);
  const tfDirs = [...new Set(relPaths.filter((p) => p.endsWith('.tf')).map(dirOf))];
  for (const dir of tfDirs) {
    const files = relPaths.filter((p) => p.endsWith('.tf') && dirOf(p) === dir);
    const texts = files.map((f) => [f, read(f) ?? '']);
    const all = texts.map((t) => t[1]).join('\n');
    let backend = null;
    for (const [, t] of texts) {
      const line = lineOf(t, /^\s*(backend\s+"|cloud\s*\{)/);
      if (line) {
        // HCP Terraform, `remote`, GCS and azurerm lock and encrypt state themselves.
        const own = /^\s*cloud\s*\{|^\s*backend\s+"(remote|gcs|azurerm)"/m.test(t);
        backend = {
          line,
          locking: own || /use_lockfile\s*=\s*true/.test(all) || /dynamodb_table/.test(all),
          encryption: own || /encryption\s*\{/.test(all) || /encrypt\s*=\s*true/.test(all),
        };
        break;
      }
    }
    const lock = join(dir, '.terraform.lock.hcl');
    // A lock file only exists when some provider is declared.
    const providers = /required_providers\s*\{|^\s*provider\s+"/m.test(all);
    // Sources look like "checkly/checkly"; a block like `provider "datadog"`.
    const named = [...all.matchAll(/source\s*=\s*"(?:[^"/]+\/)?([^"/]+)\/([^"/]+)"|^\s*provider\s+"([^"]+)"/gm)].map((m) => m[2] ?? m[3]);
    const monitoringOnly = providers && named.length > 0 && named.every((n) => /^(checkly|datadog|grafana|pagerduty|betteruptime|uptimerobot|newrelic|sentry|statuscake|opsgenie)$/.test(n));
    out.push({ path: dir, kind: 'terraform', lockfile: set.has(lock) ? lock : null, providers, backend, ...(monitoringOnly ? { monitoringOnly } : {}) });
  }
  for (const p of relPaths) {
    const b = basename(p);
    if (b === 'Chart.yaml') out.push({ path: p, kind: 'helm', lockfile: null, backend: null });
    else if (/^(docker-compose.*|compose)\.ya?ml$/.test(b)) {
      // Name and line only: the value is a secret.
      const secrets = [];
      // Test and dev compose files hold throwaway values, not what ships.
      const throwaway = isTestPath(p) || dirOf(p).split('/').some((s) => /^(dev|development|local)$/.test(s));
      (throwaway ? [] : (read(p) ?? '').split('\n')).forEach((l, i) => {
        const m = /^\s*-?\s*([A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN)[A-Z0-9_]*|[A-Z0-9_]*_KEY)\s*[:=]\s*(.*?)\s*(?:#.*)?$/.exec(l);
        const v = m?.[2].replace(/^["']|["']$/g, '');
        if (m && v && !m[1].includes('ALLOW_EMPTY') && !/^\$|^(?:yes|no|true|false)$/i.test(v)) secrets.push({ path: p, line: i + 1, name: m[1] });
      });
      out.push({ path: p, kind: 'compose', lockfile: null, backend: null, secrets });
    } else if (/\.ya?ml$/.test(b)) {
      const t = read(p) ?? '';
      if (/^apiVersion:/m.test(t) && /^kind:/m.test(t)) {
        const grace = lineOf(t, /^\s*terminationGracePeriodSeconds:\s*\d/);
        out.push({ path: p, kind: 'k8s', lockfile: null, backend: null, ...(grace && { terminationGrace: grace }) });
      }
    }
  }
  return out;
}

const EXAMPLES = /^(?:\.env|env|.+\.env)\.(example|sample|template)$/;

function gitignored(path, gitignoreText) {
  const parts = path.split('/');
  // The last matching pattern wins, so a later `!pattern` re-includes the file.
  let ignored = false;
  for (const raw of gitignoreText.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) {
    const negate = raw.startsWith('!');
    const pat = negate ? raw.slice(1) : raw;
    const dirOnly = pat.endsWith('/');
    const re = new RegExp('^' + pat.replace(/^\//, '').replace(/\/$/, '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
    if (parts.some((seg, i) => re.test(seg) && (!dirOnly || i < parts.length - 1))) ignored = !negate;
  }
  return ignored;
}

export function envFiles(relPaths, gitignoreText) {
  return relPaths.filter((p) => /^\.env(\..+)?$/.test(basename(p)) || EXAMPLES.test(basename(p))).map((p) => ({
    path: p,
    ignored: gitignored(p, gitignoreText),
    example: EXAMPLES.test(basename(p)),
  }));
}

// A Dependabot file where every update entry has `open-pull-requests-limit: 0` opens no pull requests.
function dependabotDisabled(text) {
  const entries = (text.match(/^\s*-\s*package-ecosystem:/gm) ?? []).length;
  return entries > 0 && (text.match(/^\s*open-pull-requests-limit:\s*0\s*(#.*)?$/gm) ?? []).length >= entries;
}

export function updateBots(relPaths, read) {
  const all = relPaths.filter((p) => /^(\.github\/dependabot\.ya?ml|renovate\.json5?|\.renovaterc(\.json)?|\.github\/renovate\.json5?)$/.test(p));
  const disabled = all.filter((p) => /dependabot/.test(p) && dependabotDisabled(read(p) ?? ''));
  return { active: all.filter((p) => !disabled.includes(p)), disabled };
}

// Code that makes the framework serve a spec. FastAPI serves one unless the same call turns it off.
const GENERATED = [
  /swagger-jsdoc|swaggerJsdoc\(/, /OpenApiSpex/, /generateOpenApiDocument\(/,
  /SwaggerModule\.createDocument\(/, /springdoc-openapi/, /drf[-_]spectacular/,
];
const GENERATOR_FILE = /\.(?:py|[mc]?[jt]s|ex|exs|java|kt|toml|xml|gradle|kts)$|(?:^|\/)Pipfile$/;

// FastAPI serves a spec unless the same call, possibly over several lines, passes openapi_url=None.
function fastapiLine(lines) {
  return lines.findIndex((l, i) => {
    if (/^\s*#/.test(l) || !/FastAPI\(/.test(l)) return false;
    let depth = 0;
    let args = '';
    for (const ch of lines.slice(i).join('\n').slice(l.indexOf('FastAPI(') + 7)) {
      args += ch;
      depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
      if (depth === 0) break;
    }
    return !/openapi_url\s*=\s*None/.test(args);
  });
}

export function openapi(relPaths, read) {
  const specs = relPaths.filter((p) => /\.(ya?ml|json)$/.test(p) && basename(p) !== 'package.json' && /^\s*["']?(openapi|swagger)["']?\s*:/m.test(read(p) ?? ''));
  const generated = relPaths.filter((p) => GENERATOR_FILE.test(p) && !isTestPath(p)).flatMap((p) => {
    const lines = (read(p) ?? '').split('\n');
    const plain = lines.findIndex((l) => !/^\s*(#|\/\/)/.test(l) && GENERATED.some((re) => re.test(l)));
    const fast = fastapiLine(lines);
    const line = [plain, fast].filter((n) => n >= 0).sort((a, b) => a - b)[0] ?? -1;
    return line < 0 ? [] : [{ path: p, line: line + 1, generated: true }];
  });
  return [...specs, ...generated];
}

export function loadTests(relPaths, read) {
  return relPaths.filter((p) => {
    const b = basename(p);
    if (b.endsWith('.jmx') || b === 'locustfile.py') return true;
    return /\.[mc]?[jt]s$/.test(b) && /from\s+['"]k6|require\(['"]k6/.test(read(p) ?? '');
  });
}

export function testSuites(relPaths, read) {
  const out = [];
  for (const p of relPaths) {
    const b = basename(p);
    if (b === 'package.json') {
      for (const [name, cmd] of Object.entries(json(read(p))?.scripts ?? {})) {
        // npm's placeholder `echo "Error: no test specified" && exit 1` runs nothing.
        if (name.startsWith('test') && !/^\s*echo\b.*&&\s*exit\s+[1-9]/.test(String(cmd))) out.push({ command: `npm run ${name}`, path: p });
      }
    } else if (/\.tests?\.csproj$/i.test(b)) {
      out.push({ command: 'dotnet test', path: p });
    } else if (b === 'pytest.ini' || (b === 'pyproject.toml' && /\[tool\.pytest/.test(read(p) ?? ''))) {
      out.push({ command: 'pytest', path: p });
    } else if (b.endsWith('_test.go')) out.push({ command: 'go test', path: p });
    else if (b.endsWith('_test.exs')) out.push({ command: 'mix test', path: p });
  }
  if (!out.some((s) => s.command === 'pytest')) {
    const conftest = relPaths.find((p) => basename(p) === 'conftest.py');
    const listed = relPaths.find((p) => /^requirements.*\.txt$|^pyproject\.toml$/.test(basename(p)) && /^\s*["']?pytest(?![\w-])/m.test(read(p) ?? ''));
    const path = conftest ?? listed;
    if (path) out.push({ command: 'pytest', path });
  }
  return out;
}

// Dependency names of one manifest as searchable text (package.json keys, raw text elsewhere).
function depText(m, read) {
  const text = read(m.path) ?? '';
  if (basename(m.path) !== 'package.json') return text;
  const j = json(text) ?? {};
  return Object.keys({ ...j.dependencies, ...j.devDependencies }).join('\n');
}
const hasDep = (text, name) => new RegExp(`(^|[^\\w@/-])${name}($|[^\\w-])`, 'm').test(text);

export function migrationsInfo(relPaths, gitignoreText, read) {
  const mans = manifests(relPaths, read);
  const deps = mans.map((m) => depText(m, read)).join('\n');
  let tool = null;
  let hit = null;
  for (const m of ECOSYSTEMS.flatMap((e) => e.migrations)) {
    const files = m.path ? relPaths.filter((p) => m.path.test(p)) : [];
    if (m.path ? !files.length || (m.dep && !hasDep(deps, m.dep)) : !hasDep(deps, m.dep)) continue;
    tool = m.tool;
    // A config file (alembic.ini) is not the folder of the migrations themselves.
    hit = files.find((p) => !/\.(ini|hcl)$|config\.js$/.test(p)) ?? files[0] ?? null;
    break;
  }
  if (!tool && hasDep(deps, 'mongock')) tool = 'mongock';
  const inMig = relPaths.filter((p) => p.split('/').includes('migrations'));
  const segs = hit ? dirOf(hit).split('/') : [];
  const cut = segs.indexOf('migrations');
  const folder = hit ? (cut < 0 ? dirOf(hit) : segs.slice(0, cut + 1).join('/')) : inMig.length ? inMig[0].split('/').slice(0, inMig[0].split('/').indexOf('migrations') + 1).join('/') : null;
  const ignored = /(^|\/)migrations\/?\s*$/m.test(gitignoreText) || inMig.some((p) => gitignored(p, gitignoreText));
  let record = null;
  for (const p of inMig) {
    const line = lineOf(read(p) ?? '', /_migrations|changelog/);
    if (line) { record = { path: p, line }; break; }
  }
  return { tool, folder, ignored, record };
}

export function loggingLibs(relPaths, read) {
  const text = manifests(relPaths, read).map((m) => depText(m, read)).join('\n');
  const found = ['pino', 'winston', 'bunyan', 'structlog', 'loguru', 'python-json-logger', 'serilog', 'monolog', 'logback', 'log4j'].filter((l) => hasDep(text, l));
  // Go modules are named by path, which hasDep refuses.
  const goMods = { zap: 'go.uber.org/zap', zerolog: 'github.com/rs/zerolog', logrus: 'github.com/sirupsen/logrus' };
  return [...found, ...Object.keys(goMods).filter((k) => text.includes(goMods[k]))];
}

// Server routes only: a client call (`api.get('/mcp')`, `fetch(`) names someone else's endpoint.
const MCP_ROUTE = /(?:^\s*(?:get|post|put|patch|delete|match|forward|scope)\s+|\b(?:app|router|server)\.(?:get|post|all|use)\(\s*|@app\.(?:get|post|route)\(\s*)['"`]\/mcp(?![\w-])/m;
const SERVERS = ['express', 'fastify', 'koa', 'hapi', '@nestjs/core', 'flask', 'fastapi', 'django', 'gin', 'echo', 'spring-boot',
  'hono', '@hono/node-server', 'next', '@react-router/serve', '@remix-run/serve', '@remix-run/express', 'nuxt', '@sveltejs/kit', 'starlette', 'rails', 'phoenix', 'laravel/framework'];

// One place for implied roles, shared by guessed and context roles.
export function withImplied(roles) {
  return roles.includes('mcp-server') && !roles.includes('service') ? [...roles, 'service'] : roles;
}

export function guessRoles({ relPaths, read, manifests: mans, iac: iacFacts }) {
  const text = mans.map((m) => depText(m, read)).join('\n');
  const server = SERVERS.some((s) => hasDep(text, s));
  const roles = [];
  if (!mans.length && iacFacts.length) roles.push('iac');
  if (!server && ['index.html', 'public/index.html'].some((p) => relPaths.includes(p))) roles.push('static-site');
  if (server) roles.push('service');
  // The SDK counts as a runtime dependency only; a test package's devDependency is not a server.
  const sdk = mans.some((m) => basename(m.path) === 'package.json'
    ? !isTestPath(m.path) && Object.keys(json(read(m.path))?.dependencies ?? {}).some((d) => d.startsWith('@modelcontextprotocol/'))
    : (read(m.path) ?? '').includes('@modelcontextprotocol/'));
  const mcpRoute = relPaths.some((p) => !isTestPath(p) && (/(^|\/)mcp\/route\.[jt]s$/.test(p)
    || (/\.(?:ex|exs|py|[mc]?[jt]s|rb|go|java|kt)$/.test(p) && MCP_ROUTE.test(read(p) ?? ''))));
  if (sdk || mcpRoute || hasDep(text, 'mcp')) roles.push('mcp-server');
  const lib = mans.some((m) => m.kind === 'node' && (() => { const j = json(read(m.path)) ?? {}; return j.main || j.exports; })());
  if (lib && !server) roles.push('library');
  return roles.length ? withImplied(roles) : ['ops'];
}
