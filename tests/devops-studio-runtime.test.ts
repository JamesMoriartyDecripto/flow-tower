import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inventoryRepo } from '../examples/devops-studio/scripts/inventory.mjs';
import { RUNTIME_PREDICATES } from '../examples/devops-studio/scripts/checks-rules-runtime.mjs';
import { parsePm2, parseSystemdUnit, runtimeVersions, deployFiles } from '../examples/devops-studio/scripts/detect-runtime.mjs';

describe('detect-runtime', () => {
  it('reads a pm2 ecosystem file', { timeout: 20000 }, () => {
    const [app] = parsePm2('ecosystem.config.cjs', "module.exports = { apps: [{\n  name: 'api',\n  cwd: '/root/app',\n}] };");
    expect(app.name).toBe('api');
    expect(app.user).toBeNull();
    expect(app.restartLimit).toBe(true);
    expect(app.homePaths).toEqual([{ path: 'ecosystem.config.cjs', line: 3 }]);
  });

  it('reads a systemd unit', { timeout: 20000 }, () => {
    const u = parseSystemdUnit('deploy/api.service',
      '[Service]\n# Node v20.20.2\nUser=svc\nStartLimitBurst=5\nTimeoutStopSec=20\nNoNewPrivileges=yes\nExecStart=/usr/bin/node app.js\n');
    expect(u).toMatchObject({ name: 'api.service', user: 'svc', restartLimit: true, stopTimeout: '20', nodeVersion: '20.20.2' });
    expect(u.hardening).toEqual(['NoNewPrivileges']);
  });

  it('reads runtime versions', { timeout: 20000 }, () => {
    const files: Record<string, string> = {
      '.nvmrc': '24\n',
      'package.json': '{"engines":{"node":">=20"}}',
      '.github/workflows/ci.yml': 'steps:\n  - uses: actions/setup-node@v4\n    with:\n      node-version-file: .nvmrc\n',
    };
    const r = runtimeVersions((p) => files[p] ?? null, Object.keys(files));
    expect(r).toEqual({ nvmrc: '24', engines: '>=20', ciVersions: [], pins: [{ ecosystem: 'node', version: '24', path: '.nvmrc', line: 1, floor: false }], ciPins: [] });
  });

  it('reads a node-version matrix and skips expressions', { timeout: 20000 }, () => {
    const files: Record<string, string> = {
      '.github/workflows/a.yml': 'node-version: [20, 22]\nnode-version: ${{ matrix.n }}\nnode-version-file: .nvmrc\n',
      '.github/workflows/b.yml': 'node-version:\n  - 18\n  - "20"\n',
    };
    const r = runtimeVersions((p) => files[p] ?? null, Object.keys(files));
    expect(r.ciVersions).toEqual(['20', '22', '18', '20']);
  });

  it('reads local composite actions and .travis.yml for CI versions', { timeout: 20000 }, () => {
    const act: Record<string, string> = { '.github/actions/node-install/action.yml': 'node-version: v24.x\n' };
    expect(runtimeVersions((p) => act[p] ?? null, Object.keys(act)).ciVersions).toEqual(['v24.x']);
    const trv: Record<string, string> = { '.travis.yml': "node_js:\n  - '12'\n" };
    const r = runtimeVersions((p) => trv[p] ?? null, Object.keys(trv));
    expect(r.ciVersions).toEqual(['12']);
    expect(r.ciPins[0]).toMatchObject({ version: '12', path: '.travis.yml' });
  });

  it('finds deploy files', { timeout: 20000 }, () => {
    const files: Record<string, string> = { 'docs/deploy.md': '# Deploy\n', 'deploy.sh': 'git tag v1\n' };
    const d = deployFiles(Object.keys(files), (p) => files[p] ?? null);
    expect(d).toEqual({ runbooks: [], guides: ['docs/deploy.md'], scripts: ['deploy.sh'], tags: true });
  });

  it('treats a unit without User= as a user unit logging to journald', { timeout: 20000 }, () => {
    const u = parseSystemdUnit('a.service', 'ExecStart=/home/me/app/run\n');
    expect(u.homePaths).toEqual([]);
    expect(u.logRotation).toBe(true);
    const f = parseSystemdUnit('b.service', 'User=app\nStandardOutput=append:/var/log/b.log\nExecStart=/home/me/run\n');
    expect(f.logRotation).toBe(false);
    expect(f.homePaths).toHaveLength(1);
  });

  it('marks only WantedBy=default.target without User= as a user unit', { timeout: 20000 }, () => {
    expect(parseSystemdUnit('a.service', 'ExecStart=/x\n[Install]\nWantedBy=default.target\n').userUnit).toBe(true);
    expect(parseSystemdUnit('b.service', 'ExecStart=/x\n[Install]\nWantedBy=multi-user.target\n').userUnit).toBe(false);
    expect(parseSystemdUnit('c.service', 'ExecStart=/x\n').userUnit).toBe(false);
  });
});

const tmp = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'rt-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return inventoryRepo(dir);
};

describe('compose secrets and migrations review fixes', () => {
  const secretsOf = (files: Record<string, string>) => tmp(files).iac.flatMap((i) => (i as { secrets?: { name: string }[] }).secrets ?? []).map((s) => s.name);
  it('ignores empty-allowed, variable and boolean values', { timeout: 20000 }, () => {
    expect(secretsOf({ 'docker-compose.yml': 'services:\n  d:\n    environment:\n      MYSQL_ALLOW_EMPTY_PASSWORD: "yes"\n      POSTGRES_PASSWORD: $DB_PASSWORD\n' })).toEqual([]);
  });
  it('flags a literal SECRET_KEY_BASE', { timeout: 20000 }, () => {
    expect(secretsOf({ 'docker-compose.yml': 'services:\n  d:\n    environment:\n      SECRET_KEY_BASE: abcdef\n' })).toEqual(['SECRET_KEY_BASE']);
  });
  it('skips a test compose file', { timeout: 20000 }, () => {
    expect(secretsOf({ 'docker-compose.test.yml': 'services:\n  d:\n    environment:\n      SECRET_KEY_BASE: abcdef\n' })).toEqual([]);
  });
  it('fails DOP19 for manage.py migrate at start', { timeout: 20000 }, () => {
    const r = tmp({ Dockerfile: 'FROM python:3\nCMD ["sh", "start.sh"]\n', 'start.sh': 'python manage.py migrate && exec gunicorn app\n' });
    expect(r.shellEntrypoints[0].migrates).toBe(true);
  });
});

describe('container facts', () => {
  const docker = '# license\nFROM node:20@sha256:abc\nCMD ["node", "x.js"]\n';

  it('takes the user from manifests', { timeout: 20000 }, () => {
    const withPod = tmp({ Dockerfile: docker, 'k8s/deploy.yaml': 'spec:\n  securityContext:\n    runAsNonRoot: true\n' });
    const r = RUNTIME_PREDICATES.DOP11(withPod as never, () => []);
    expect(r.evidence.some((e: { note: string }) => e.note === 'container runs as root')).toBe(false);
    expect(r.evidence.some((e: { note: string }) => e.note === 'image has no USER; manifests enforce non-root')).toBe(true);
    expect(r.status).toBe('open');
    const bare = RUNTIME_PREDICATES.DOP11(tmp({ Dockerfile: docker }) as never, () => []);
    expect(bare.evidence).toContainEqual({ path: 'Dockerfile', line: 2, note: 'container runs as root' });
  });

  it('ignores a commented runAsNonRoot and a dev Dockerfile entrypoint', { timeout: 20000 }, () => {
    expect(tmp({ 'chart/values.yaml': '# runAsNonRoot: true\n' }).podSecurity).toEqual([]);
    const dev = tmp({ 'Dockerfile.dev': 'FROM node:20\nCMD npm run dev\n' });
    expect(RUNTIME_PREDICATES.DOP38({ ...dev, shutdown: [{ path: 'a.js', line: 1 }], supervisor: [] } as never, () => []).status).not.toBe('fail');
  });

  it('does not call a pm2 app without uid root or unlimited', { timeout: 20000 }, () => {
    const notes = (json: string) => RUNTIME_PREDICATES.DOP11(tmp({ 'ecosystem.config.json': json }) as never, () => []).evidence.map((e: { note: string }) => e.note);
    const plain = notes('{ "apps": [\n{ "name": "api", "script": "x.js" }\n] }');
    expect(plain).not.toContain('runs as root');
    expect(plain).not.toContain('no restart limit');
    expect(plain).toContain('pm2 runs as the user who starts it: check it is not root');
    expect(notes('{ "apps": [\n{ "name": "api", "script": "x.js", "autorestart": false }\n] }')).toContain('autorestart disabled');
  });

  it('checks that a shell entrypoint execs the app', { timeout: 20000 }, () => {
    const cmd = 'FROM node:20@sha256:abc\nCMD ["sh", "start.sh"]\n';
    const no = tmp({ Dockerfile: cmd, 'start.sh': '#!/bin/sh\nnode server.js\n' });
    expect(no.shellEntrypoints).toEqual([{ path: 'Dockerfile', line: 2, script: 'start.sh', exec: false }]);
    expect(RUNTIME_PREDICATES.DOP38({ ...no, shutdown: [{ path: 'a.js', line: 1 }], supervisor: [] } as never, () => []).status).toBe('fail');
    const yes = tmp({ Dockerfile: cmd, 'start.sh': '#!/bin/sh\nexec node server.js\n' });
    expect(yes.shellEntrypoints[0].exec).toBe(true);
  });

  it('judges an exec-form entrypoint script over the CMD', { timeout: 20000 }, () => {
    const df = 'FROM node:20\nCOPY docker-entrypoint.sh /\nENTRYPOINT ["docker-entrypoint.sh"]\nCMD ["node","app.js"]\n';
    const no = tmp({ Dockerfile: df, 'docker-entrypoint.sh': '#!/bin/sh\nnode migrate.js\nnode app.js\n' });
    expect(no.shellEntrypoints).toEqual([{ path: 'Dockerfile', line: 3, script: 'docker-entrypoint.sh', exec: false }]);
    const yes = tmp({ Dockerfile: df, 'docker-entrypoint.sh': '#!/bin/sh\nnode migrate.js\nexec "$@"\n' });
    expect(yes.shellEntrypoints[0].exec).toBe(true);
  });

  it('leaves an inherited image user to verify, but fails a bare official base', { timeout: 20000 }, () => {
    const notes = (f: Record<string, string>) => RUNTIME_PREDICATES.DOP11(tmp(f) as never, () => []).evidence.map((e: { note: string }) => e.note);
    const inh = notes({ Dockerfile: 'FROM documenso/documenso:1.0\nCMD ["x"]\n' });
    expect(inh).toContain('inherits USER from documenso/documenso:1.0: to verify');
    expect(inh).not.toContain('container runs as root');
    expect(notes({ Dockerfile: 'FROM node:22\nCMD ["x"]\n' })).toContain('container runs as root');
  });

  it('skips a development Dockerfile in DOP11 and DOP38', { timeout: 20000 }, () => {
    const r = tmp({ 'docker/development/Dockerfile.gotenberg': 'FROM node:22\nCMD node x.js\n' });
    expect(RUNTIME_PREDICATES.DOP11(r as never, () => []).evidence.map((e: { note: string }) => e.note)).not.toContain('container runs as root');
    expect(RUNTIME_PREDICATES.DOP38({ ...r, shutdown: [{ path: 'a.js', line: 1 }], supervisor: [] } as never, () => []).status).not.toBe('fail');
  });

  it('records a migration run at start and a k8s stop timeout', { timeout: 20000 }, () => {
    const m = tmp({ Dockerfile: 'FROM node:20@sha256:abc\nCMD ["sh", "start.sh"]\n', 'start.sh': 'npx prisma migrate deploy && exec node server.js\n' });
    expect(m.shellEntrypoints[0].migrates).toBe(true);
    const k = tmp({ 'k8s/d.yaml': 'apiVersion: apps/v1\nkind: Deployment\nspec:\n  terminationGracePeriodSeconds: 30\n' });
    const r = RUNTIME_PREDICATES.DOP38({ ...k, shutdown: [{ path: 'a.js', line: 1 }] } as never, () => []);
    expect(r.evidence[0].note).toContain('stop timeout');
  });
});
