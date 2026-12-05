import { describe, it, expect } from 'vitest';
import { parsePm2, parseSystemdUnit, runtimeVersions, deployFiles } from '../examples/devops-studio/scripts/detect-runtime.mjs';

describe('detect-runtime', () => {
  it('reads a pm2 ecosystem file', { timeout: 20000 }, () => {
    const [app] = parsePm2('ecosystem.config.cjs', "module.exports = { apps: [{\n  name: 'api',\n  cwd: '/root/app',\n}] };");
    expect(app.name).toBe('api');
    expect(app.user).toBeNull();
    expect(app.restartLimit).toBe(false);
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

  it('finds deploy files', { timeout: 20000 }, () => {
    const files: Record<string, string> = { 'docs/deploy.md': '# Deploy\n', 'deploy.sh': 'git tag v1\n' };
    const d = deployFiles(Object.keys(files), (p) => files[p] ?? null);
    expect(d).toEqual({ runbooks: ['docs/deploy.md'], scripts: ['deploy.sh'], tags: true });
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
