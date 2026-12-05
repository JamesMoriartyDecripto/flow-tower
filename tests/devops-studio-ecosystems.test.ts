import { describe, it, expect } from 'vitest';
import { manifests, migrationsInfo } from '../examples/devops-studio/scripts/detect-files.mjs';
import { runtimeVersions } from '../examples/devops-studio/scripts/detect-runtime.mjs';
import { isTestPath } from '../examples/devops-studio/scripts/ecosystems.mjs';
import { PREDICATES } from '../examples/devops-studio/scripts/checks-rules.mjs';

const reader = (files: Record<string, string>) => (p: string) => files[p] ?? null;
const rt = (files: Record<string, string>) => runtimeVersions(reader(files), Object.keys(files));
const dop39 = (files: Record<string, string>) =>
  PREDICATES.DOP39({ runtime: rt(files), supervisor: [] }, {});

describe('isTestPath review fixes', () => {
  it('separates product folders from test folders', { timeout: 20000 }, () => {
    for (const p of ['src/e2e/encrypt.ts', 'packages/playwright/src/server.ts', 'api/spec/openapi.yaml', 'src/ABTest.java']) expect(isTestPath(p)).toBe(false);
    for (const p of ['e2e/login.spec.ts', 'src/UserServiceTest.java']) expect(isTestPath(p)).toBe(true);
  });
});

describe('isTestPath testing folder', () => {
  it('counts testing like test', { timeout: 20000 }, () => {
    expect(isTestPath('docker/testing/compose.yml')).toBe(true);
  });
});

describe('isTestPath test- prefix', () => {
  it('treats scripts/test-api.ts as a test file', { timeout: 20000 }, () => {
    expect(isTestPath('scripts/test-api.ts')).toBe(true);
  });
});

describe('devops-studio ecosystems', () => {
  it('recognises test paths by folder and file name', { timeout: 20000 }, () => {
    for (const p of ['src/lib/url.test.ts', 'packages/app-tests/e2e/a.spec.ts', 'svc/handler_test.go', 'tests/x.py', 'docker-compose.test.yml']) expect(isTestPath(p)).toBe(true);
    for (const p of ['src/index.ts', 'src/testing-utils.ts', 'latest/main.go']) expect(isTestPath(p)).toBe(false);
  });

  it('counts PEP 621 dependencies and finds uv.lock', { timeout: 20000 }, () => {
    const files = {
      'backend/pyproject.toml': '[project]\nname = "a"\ndependencies = [\n  "fastapi",\n  "sqlmodel>=0.1",\n  "alembic",\n]\n',
      'backend/uv.lock': '',
    };
    const m = manifests(Object.keys(files), reader(files));
    expect(m).toEqual([{ path: 'backend/pyproject.toml', kind: 'python', dependencies: 3, lockfile: 'backend/uv.lock' }]);
  });

  it('finds a root lockfile for a workspace member', { timeout: 20000 }, () => {
    const files = { 'package.json': '{"workspaces":["frontend"]}', 'frontend/package.json': '{"dependencies":{"a":"1"}}', 'bun.lock': '' };
    const m = manifests(Object.keys(files), reader(files));
    expect(m.find((x) => x.path === 'frontend/package.json')?.lockfile).toBe('bun.lock');
  });

  it('detects migration tools and their folders', { timeout: 20000 }, () => {
    const py = { 'backend/alembic.ini': '', 'backend/app/alembic/versions/abc_init.py': '' };
    const a = migrationsInfo(Object.keys(py), '', reader(py));
    expect(a.tool).toBe('alembic');
    expect(a.folder).toBe('backend/app/alembic/versions');
    const rb = { 'db/migrate/20240101000000_init.rb': '' };
    expect(migrationsInfo(Object.keys(rb), '', reader(rb)).tool).toBe('rails');
    const none = { 'README.md': '' };
    expect(migrationsInfo(Object.keys(none), '', reader(none)).tool).toBeNull();
  });

  it('fails DOP39 when python pin and CI disagree', { timeout: 20000 }, () => {
    const wf = (v: string) => `jobs:\n  t:\n    steps:\n      - uses: actions/setup-python@v5\n        with:\n          python-version: "${v}"\n`;
    const bad = dop39({ '.python-version': '3.12\n', '.github/workflows/ci.yml': wf('3.11') });
    expect(bad.status).toBe('fail');
    const text = JSON.stringify(bad.evidence);
    expect(text).toContain('.python-version');
    expect(text).toContain('.github/workflows/ci.yml');
    expect(dop39({ '.python-version': '3.12\n', '.github/workflows/ci.yml': wf('3.12') }).status).not.toBe('fail');
  });

  it('reads go.mod and Dockerfile pins', { timeout: 20000 }, () => {
    const r = rt({ 'go.mod': 'module x\n\ngo 1.23\n', Dockerfile: 'FROM python:3.12-slim\n' });
    expect(r.pins).toContainEqual({ ecosystem: 'go', version: '1.23', path: 'go.mod', line: 3, floor: true });
    expect(r.pins).toContainEqual({ ecosystem: 'python', version: '3.12', path: 'Dockerfile', line: 1, floor: false });
  });

  it('treats the go line as a minimum, not the running version', { timeout: 20000 }, () => {
    const docker = 'FROM golang:1.27\n';
    expect(dop39({ 'go.mod': 'module x\n\ngo 1.25.0\ntoolchain go1.27.1\n', Dockerfile: docker }).status).not.toBe('fail');
    expect(dop39({ 'go.mod': 'module x\n\ngo 1.28\n', Dockerfile: docker }).status).toBe('fail');
  });
});
