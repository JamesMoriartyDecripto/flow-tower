import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { parseContext, inventory, inventoryRepo } from '../examples/devops-studio/scripts/inventory.mjs';
import { RUNTIME_PREDICATES as PREDICATES } from '../examples/devops-studio/scripts/checks-rules-runtime.mjs';

const SCRIPT = 'examples/devops-studio/scripts/inventory.mjs';
const PRISMA = 'model User {\n  id Int @id\n}\n';

function put(dir: string, rel: string, text: string): void {
  mkdirSync(join(dir, rel, '..'), { recursive: true });
  writeFileSync(join(dir, rel), text);
}

function setup() {
  const base = mkdtempSync(join(tmpdir(), 'inv-'));
  const a = join(base, 'repo-a');
  const b = join(base, 'repo-b');
  put(a, 'package.json', JSON.stringify({ dependencies: { express: '4.0.0', mongoose: '8.0.0' } }));
  put(a, 'package-lock.json', '{}');
  put(a, 'src/db.js', "const uri = 'mongodb+srv://user:s3cretpw@cluster0.example.net/app';\n");
  put(a, 'src/app.js', "fetch('http://repo-b:8080/');\n");
  put(a, 'prisma/schema.prisma', PRISMA);
  put(b, 'package.json', JSON.stringify({ name: 'b' }));
  put(b, 'prisma/schema.prisma', PRISMA);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: a, stdio: 'ignore' });
  git('init');
  git('add', '.');
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-m', 'init');
  const ctx = join(base, 'context.md');
  writeFileSync(ctx, [
    '- **Stage**: pre-production (nothing yet)',
    '- **Deploy model**: manual',
    '- **Artifact**: commit',
    '- **Code host plan**: GitHub Free, no branch protection',
  ].join('\n'));
  return { base, a, b, ctx };
}

describe('mcp route guess', () => {
  const guess = (rel: string, text: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'mcp-'));
    put(dir, rel, text);
    return inventoryRepo(dir).roles;
  };
  it('ignores a client call to /mcp-servers', { timeout: 20000 }, () => {
    expect(guess('src/settings.ts', "api.get('/mcp-servers')\n")).not.toContain('mcp-server');
  });
  it('sees a Phoenix route', { timeout: 20000 }, () => {
    expect(guess('router.ex', '  post "/mcp", MCP.MCPController, :handle\n')).toContain('mcp-server');
  });
});

describe('plan tier', () => {
  it('reads the word after GitHub only', { timeout: 20000 }, () => {
    const c = parseContext('- **Code host plan**: GitHub Free, private repos, a team of three\n');
    expect(c.plan).toMatchObject({ protection: false, environments: false, codeScanning: false });
  });
});

describe('devops-studio inventory', () => {
  it('reads file routes and platform health checks', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-health-'));
    put(dir, 'apps/web/app/api/health/route.ts', 'export const GET = () => Response.json({ ok: true });\n');
    put(dir, 'render.yaml', 'services:\n  - healthCheckPath: /healthz\n');
    const facts = inventoryRepo(dir);
    expect(facts.health.map((h) => h.route)).toContain('/api/health');
    expect(facts.platformChecks[0]).toMatchObject({ path: 'render.yaml', line: 2 });
  });

  it('reads context, repos, links and shared schemas', { timeout: 20000 }, () => {
    const { a, b, ctx } = setup();
    const context = parseContext(readFileSync(ctx, 'utf8'));
    expect(context.stage).toBe('pre-production');
    expect(context.deploy).toBe('manual');
    expect(context.artifact).toBe('commit');
    expect(context.plan.protection).toBe(false);
    expect(context.plan.codeScanning).toBeNull();
    const facts = inventory([a, b], context);
    const [ra, rb] = facts.repos;
    expect(ra.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(rb.commit).toBeNull();
    expect(ra.roles).toContain('service');
    expect(facts.map.links.some((l) => l.from === 'repo-a' && l.to === 'repo-b')).toBe(true);
    expect(facts.map.sharedSchemas).toHaveLength(1);
    expect(facts.map.sharedSchemas[0].identical).toBe(true);
  });

  it('reads indexes from a Prisma schema', { timeout: 20000 }, () => {
    const base = mkdtempSync(join(tmpdir(), 'inv-prisma-'));
    put(base, 'prisma/schema.prisma', 'model U {\n  email String @unique\n}\n');
    const facts = inventory([base], parseContext(''));
    expect(facts.repos[0].mongo.indexes).toEqual([{ path: 'prisma/schema.prisma', line: 2 }]);
  });

  it('scans Elixir sources and skips colocated test files', { timeout: 20000 }, () => {
    const base = mkdtempSync(join(tmpdir(), 'inv-ex-'));
    put(base, 'lib/app/router.ex', 'get "/health", Health, :show\n');
    put(base, 'src/x.test.ts', "fetch('http://10.0.0.5:8080');\n");
    const repo = inventory([base], parseContext('')).repos[0];
    expect(repo.languages.ex).toBe(1);
    expect(repo.config.hardcoded).toEqual([]);
  });

  it('CLI writes facts without the password; missing dir exits 1', { timeout: 20000 }, () => {
    const { base, a, b, ctx } = setup();
    const out = join(base, 'facts.json');
    const ok = spawnSync('node', [SCRIPT, a, b, '--context', ctx, '--out', out], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    const json = readFileSync(out, 'utf8');
    expect(JSON.parse(json).version).toBe(2);
    expect(json).not.toContain('s3cretpw');
    const bad = spawnSync('node', [SCRIPT, join(base, 'nope')], { encoding: 'utf8' });
    expect(bad.status).toBe(1);
  });

  it('splits context roles and implies service for mcp-server', { timeout: 20000 }, () => {
    expect(parseContext('- **Repos and roles**: `x` (mcp-server, service), `y` (library)').roles).toEqual({ x: ['mcp-server', 'service'], y: ['library'] });
    const base = mkdtempSync(join(tmpdir(), 'inv-'));
    const x = join(base, 'x');
    put(x, 'package.json', JSON.stringify({ dependencies: { '@modelcontextprotocol/server': '1.0.0' } }));
    const guessed = inventory([x], parseContext('')).repos[0];
    expect(guessed.roles).toEqual(['mcp-server', 'service']);
    expect(guessed.mcp).not.toBeNull();
    const ctx = parseContext('- **Repos and roles**: `x` (mcp-server)');
    expect(inventory([x], ctx).repos[0].roles).toEqual(['mcp-server', 'service']);
  });

  it('ignores credentialed URIs found only in test files', { timeout: 20000 }, () => {
    const r = join(mkdtempSync(join(tmpdir(), 'inv-')), 'r');
    put(r, 'src/__tests__/db.test.js', "const u = 'mongodb://user:s3cretpw@db.host/app';\n");
    expect(inventory([r], parseContext('')).repos[0].mongo.uris).toEqual([]);
  });

  it('does not follow a symlinked fixed file out of the repo', { timeout: 20000 }, () => {
    const base = mkdtempSync(join(tmpdir(), 'inv-'));
    writeFileSync(join(base, 'private.txt'), '20.1.1-private\n');
    const r = join(base, 'r');
    put(r, 'package.json', '{}');
    symlinkSync(join(base, 'private.txt'), join(r, '.nvmrc'));
    const out = inventory([r], parseContext(''));
    expect(out.repos[0].runtime.nvmrc).toBeNull();
    expect(JSON.stringify(out)).not.toContain('private');
  });
  it('reads the tier and profile from the example context', { timeout: 20000 }, () => {
    const ctx = parseContext(readFileSync('examples/devops-studio/context-example.md', 'utf8'));
    expect(ctx.tier).toBe(3);
    expect(ctx.profile.org).toBe('startup');
  });
  it('finds a server-managed shutdown and skips test Dockerfiles', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-py-'));
    put(dir, 'pyproject.toml', '[project]\ndependencies = [\n  "uvicorn",\n]\n');
    put(dir, 'Dockerfile.playwright', 'FROM node:20\n');
    const r = inventoryRepo(dir);
    expect(r.shutdown).toEqual([{ path: 'pyproject.toml', line: 3, via: 'server' }]);
    expect(r.dockerfiles[0].test).toBe(true);
    expect(PREDICATES.DOP11(r, () => []).evidence.map((e: { path?: string }) => e.path)).not.toContain('Dockerfile.playwright');
  });
  it('keeps a lockfile over 1 MiB', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-lock-'));
    put(dir, 'package.json', '{"dependencies":{"a":"1"}}');
    put(dir, 'package-lock.json', ' '.repeat(1.2 * 1024 * 1024));
    expect(inventoryRepo(dir).manifests[0].lockfile).toBe('package-lock.json');
  });
  it('finds FastAPI and Phoenix as draining servers', { timeout: 20000 }, () => {
    const py = mkdtempSync(join(tmpdir(), 'inv-fa-'));
    put(py, 'pyproject.toml', '[project]\ndependencies = [\n  "fastapi[standard]>=0.115",\n]\n');
    expect(inventoryRepo(py).shutdown).toEqual([{ path: 'pyproject.toml', line: 3, via: 'server' }]);
    const ex = mkdtempSync(join(tmpdir(), 'inv-ex-'));
    put(ex, 'mix.exs', 'defp deps do\n  [{:phoenix, "~> 1.7"}]\nend\n');
    expect(inventoryRepo(ex).shutdown).toEqual([{ path: 'mix.exs', line: 2, via: 'server' }]);
  });

  it('reads plan names and disabled Dependabot', { timeout: 20000 }, () => {
    const team = parseContext('- **Code host plan**: GitHub Team, private repos').plan;
    expect(team).toMatchObject({ protection: true, environments: false });
    expect(parseContext('- **Code host plan**: GitHub Enterprise Cloud').plan.environments).toBe(true);
    const dir = mkdtempSync(join(tmpdir(), 'inv-bot-'));
    put(dir, '.github/dependabot.yml', 'version: 2\nupdates:\n  - package-ecosystem: npm\n    directory: /\n    open-pull-requests-limit: 0\n');
    const f = inventoryRepo(dir);
    expect(f.update_bots).toEqual([]);
    expect(f.update_bots_disabled).toEqual(['.github/dependabot.yml']);
  });

  it('records the history depth', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-hist-'));
    put(dir, 'a.txt', 'x');
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, stdio: 'ignore' });
    git('init');
    git('add', '.');
    git('commit', '-m', 'one');
    expect(inventoryRepo(dir).history).toEqual({ commits: 1, shallow: false });
  });

  it('keeps guessed roles and mcp facts when the form says service', { timeout: 20000 }, () => {
    const base = mkdtempSync(join(tmpdir(), 'inv-'));
    const dir = join(base, 'svc');
    put(dir, 'mix.exs', 'x');
    put(dir, 'lib/app_web/router.ex', 'forward "/mcp", McpPlug\n');
    const facts = inventory([dir], parseContext('- **Repos and roles**: `svc` (service)'));
    expect(facts.repos[0].roles).toContain('service');
    expect(facts.repos[0].guessedRoles).toContain('mcp-server');
    expect(facts.repos[0].mcp).not.toBeNull();
  });

  it('ignores the MCP SDK in a test package devDependencies', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-'));
    put(dir, 'e2e/package.json', JSON.stringify({ devDependencies: { '@modelcontextprotocol/sdk': '1.0.0' } }));
    expect(inventoryRepo(dir).roles).not.toContain('mcp-server');
  });

  it('records generated API specs but never a package.json', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-'));
    put(dir, 'app/main.py', 'app = FastAPI(title="x")\n');
    put(dir, 'other/main.py', 'app = FastAPI(openapi_url=None)\n');
    put(dir, 'package.json', JSON.stringify({ scripts: { 'openapi:build': 'x' } }));
    expect(inventoryRepo(dir).openapi).toEqual([{ path: 'app/main.py', line: 1, generated: true }]);
  });

  it('ignores the npm placeholder test script and finds a C# test project', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-'));
    put(dir, 'package.json', JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } }));
    expect(inventoryRepo(dir).tests.suites).toEqual([]);
    put(dir, 'tests/Api.Tests/Api.Tests.csproj', '<Project></Project>');
    expect(inventoryRepo(dir).tests.suites.map((s) => s.command)).toEqual(['dotnet test']);
  });

  it('separates deploy guides from runbooks', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-'));
    put(dir, 'docs/deploystack.md', '# Stack\n');
    put(dir, 'docs/runbooks/rollback.md', '# Rollback\n');
    const d = inventoryRepo(dir).deploy;
    expect(d.guides).toEqual(['docs/deploystack.md']);
    expect(d.runbooks).toEqual(['docs/runbooks/rollback.md']);
  });

  it('counts go.mod requires as dependencies without go.sum', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-'));
    put(dir, 'go.mod', 'module x\ngo 1.22\nrequire a.com/a v1.0.0\nrequire b.com/b v1.0.0\n');
    expect(inventoryRepo(dir).manifests[0]).toMatchObject({ kind: 'go', dependencies: 2, lockfile: null });
  });

  it('sees a test compose file with a database as integration services', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'inv-'));
    put(dir, 'docker-compose.test.yml', 'services:\n  db:\n    image: postgres:16\n');
    const i = inventoryRepo(dir).tests.integration;
    expect(i.services).toBe(true);
    expect(i.evidence).toEqual(['docker-compose.test.yml']);
  });
});
