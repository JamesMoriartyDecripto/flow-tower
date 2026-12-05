import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseGithubWorkflow, parseGitlabCi } from '../examples/devops-studio/scripts/detect-ci.mjs';
import { parseOtherCi } from '../examples/devops-studio/scripts/detect-ci-other.mjs';
import { inventoryRepo } from '../examples/devops-studio/scripts/inventory.mjs';

const SHA = 'a'.repeat(40);
const MAIN = `name: ci
on: [pull_request]
permissions: { contents: read }
jobs:
  build:
    runs-on: ubuntu-latest
    environment: production
    services:
      db:
        image: mongo:7
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@${SHA}
      - run: |
          npm ci
          npm test
        env:
          K: \${{ secrets.DEPLOY_KEY }}
`;

describe('detect-ci review fixes of steps 21-24', () => {
  const wf = (steps: string, job = '') => `on: push\njobs:\n  t:\n    runs-on: ubuntu-latest\n${job}    steps:\n${steps}`;
  it('keeps a declared service for make test', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', wf('      - run: make test\n', '    services:\n      db:\n        image: postgres:16\n'));
    expect(f.services.map((s) => s.image)).toEqual(['postgres:16']);
  });
  it('counts a compose up before the test on one line', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', wf('      - run: docker compose up -d db && npm test\n'));
    expect(f.services).toHaveLength(1);
  });
  it('follows a script under the working-directory', { timeout: 20000 }, () => {
    const read = (p: string) => (p === 'backend/scripts/t.sh' ? 'pytest\n' : null);
    const f = parseGithubWorkflow('w.yml', wf('      - run: bash scripts/t.sh\n        working-directory: backend\n'), read);
    expect(f.runs[0].kinds).toContain('test');
  });
  it('finds runs-on at 4-space job indentation', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', 'on: push\njobs:\n    t:\n        runs-on: self-hosted\n        steps:\n            - run: npm test\n');
    expect(f.runs[0].runsOn).toBe('self-hosted');
  });
  it('sets deploy tags for an image tagged with the commit', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'ci-tag-'));
    mkdirSync(join(dir, '.github/workflows'), { recursive: true });
    writeFileSync(join(dir, '.github/workflows/r.yml'), wf('      - uses: docker/build-push-action@v5\n        with:\n          push: true\n          tags: ghcr.io/x/y:${{ github.sha }}\n'));
    expect(inventoryRepo(dir).deploy.tags).toBe(true);
  });
});

describe('detect-ci script chains', () => {
  const wf = (steps: string) => `on: push\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n${steps}`;
  it('follows two levels under the working-directory', { timeout: 20000 }, () => {
    const files: Record<string, string> = {
      'backend/scripts/a.sh': 'bash scripts/b.sh\n',
      'backend/scripts/b.sh': 'coverage run -m pytest tests/\n',
    };
    const f = parseGithubWorkflow('w.yml', wf('      - run: bash scripts/a.sh\n        working-directory: backend\n'), (p: string) => files[p] ?? null);
    expect(f.runs[0].kinds).toContain('test');
  });
  it('does not loop on a script that calls itself', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', wf('      - run: bash a.sh\n'), (p: string) => (p === 'a.sh' ? 'bash a.sh\n' : null));
    expect(f.runs[0].kinds).not.toContain('test');
  });
  it('does not count an install as a test run', { timeout: 20000 }, () => {
    const kinds = (cmd: string) => parseGithubWorkflow('w.yml', wf(`      - run: ${cmd}\n`), () => null).runs[0].kinds;
    expect(kinds('npm install --save-dev jest')).not.toContain('test');
    expect(kinds('npm ci && npx jest')).toContain('test');
    expect(kinds('pip install pytest && pytest')).toContain('test');
  });
});

describe('detect-ci github', () => {
  it('reads the main facts', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('.github/workflows/ci.yml', MAIN);
    expect(f.triggers).toEqual(['pull_request']);
    expect(f.permissions).toBe('top');
    expect(f.uses.map((u) => u.pinned)).toEqual([false, true]);
    expect(f.environments).toEqual([{ name: 'production', line: 7 }]);
    expect(f.secrets).toEqual(['DEPLOY_KEY']);
    expect(f.runs).toEqual([{ kinds: [], line: 15, runsOn: 'ubuntu-latest' }, { kinds: ['test'], line: 16, runsOn: 'ubuntu-latest' }]);
    expect(f.services).toEqual([{ image: 'mongo:7', line: 10, job: 'build' }]);
  });

  it('classifies other stacks audits and not shardIndex', { timeout: 20000 }, () => {
    const wf = (run: string) => `on: push\njobs:\n  a:\n    steps:\n      - run: ${run}\n`;
    expect(parseGithubWorkflow('w.yml', wf('mix hex.audit')).runs[0].kinds).toContain('audit');
    expect(parseGithubWorkflow('w.yml', wf('echo matrix.shardIndex')).runs[0].kinds).not.toContain('index');
  });

  it('reads map-style triggers', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', 'on:\n  push:\n    branches: [main]\n  pull_request:\njobs: {}\n');
    expect(f.triggers).toEqual(['push', 'pull_request']);
  });

  it('reports partial permissions', { timeout: 20000 }, () => {
    const t = 'on: push\njobs:\n  a:\n    permissions:\n      contents: read\n    steps: []\n  b:\n    steps: []\n';
    expect(parseGithubWorkflow('w.yml', t).permissions).toBe('partial');
  });

  it('keeps pull_request_target', { timeout: 20000 }, () => {
    expect(parseGithubWorkflow('w.yml', 'on: pull_request_target\n').triggers).toEqual(['pull_request_target']);
  });

  it('keeps a Bearer token out of the facts', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', 'on: push\njobs:\n  a:\n    steps:\n      - run: curl -H "Authorization: Bearer s3cretTok"\n');
    expect(JSON.stringify(f)).not.toContain('s3cretTok');
  });

  it('stores no command text', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', "on: push\njobs:\n  a:\n    steps:\n      - run: curl -u user:pw https://x -H 'X-API-Key: k'\n");
    const json = JSON.stringify(f);
    expect(json).not.toContain('pw');
    expect(json).not.toContain('X-API-Key: k');
  });

  it('flags a reusable workflow call', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', 'on: push\njobs:\n  a:\n    uses: org/repo/.github/workflows/b.yml@main\n');
    expect(f.uses.map((u) => u.reusable)).toEqual([true]);
  });

  it('counts a regular actions.lock but not a symlink', { timeout: 20000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'dop-lock-'));
    try {
      mkdirSync(join(dir, 'a/.github/workflows'), { recursive: true });
      mkdirSync(join(dir, 'b/.github/workflows'), { recursive: true });
      writeFileSync(join(dir, 'a/.github/workflows/actions.lock'), '{}');
      writeFileSync(join(dir, 'real.lock'), '{}');
      symlinkSync(join(dir, 'real.lock'), join(dir, 'b/.github/workflows/actions.lock'));
      expect(inventoryRepo(join(dir, 'a')).ci_lockfile).toBe(true);
      expect(inventoryRepo(join(dir, 'b')).ci_lockfile).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it('classifies a called script, compose up and uv run pytest', { timeout: 20000 }, () => {
    const wf = (cmd: string) => `on: [pull_request]\njobs:\n  t:\n    steps:\n      - run: ${cmd}\n`;
    const read = (p: string) => (p === 'scripts/tests-start.sh' ? 'pytest -q\n' : null);
    expect(parseGithubWorkflow('w.yml', wf('bash scripts/tests-start.sh'), read).runs[0].kinds).toContain('test');
    expect(parseGithubWorkflow('w.yml', wf('bash scripts/tests-start.sh')).runs[0].kinds).not.toContain('test');
    expect(parseGithubWorkflow('w.yml', wf('docker compose up -d --wait db')).services).toEqual([]);
    expect(parseGithubWorkflow('w.yml', wf('uv run pytest')).runs[0].kinds).toContain('test');
  });

  it('reads Travis files', { timeout: 20000 }, () => {
    const f = parseOtherCi('.travis.yml', 'language: node_js\nservices:\n  - mongodb\nscript: npm test\n');
    expect(f).toMatchObject({ system: 'travis', triggers: ['pull_request'], services: [{ image: 'mongodb', line: 3 }] });
    expect(f?.runs[0].kinds).toContain('test');
  });

  it('flags a privileged trigger that checks out the PR head', { timeout: 20000 }, () => {
    const wf = (on: string) => `on: ${on}\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: \${{ github.event.workflow_run.head_sha }}\n`;
    expect(parseGithubWorkflow('w.yml', wf('workflow_run')).untrustedCheckout).toEqual({ line: 7 });
    expect(parseGithubWorkflow('w.yml', wf('pull_request')).untrustedCheckout).toBeNull();
  });

  it('review fixes for gates, azure, circleci, jenkins and checkout', { timeout: 20000 }, () => {
    const gate = "    if: github.repository == 'acme/app'\n";
    expect(parseGithubWorkflow('w.yml', `on: push\njobs:\n  test:\n    steps: []\n  publish:\n${gate}    steps: []\n`).gatedTo).toBeNull();
    expect(parseOtherCi('azure-pipelines.yml', 'pr: none\n')?.triggers).toEqual([]);
    expect(parseOtherCi('azure-pipelines.yml', 'trigger:\n  - main\n')?.triggers).toEqual(['pull_request']);
    const circle = 'jobs:\n  build:\n    docker:\n      - image: cimg/node:20\n  lint:\n    docker:\n      - image: cimg/python:3.12\n';
    expect(parseOtherCi('.circleci/config.yml', circle)?.services).toEqual([]);
    const jf = parseOtherCi('Jenkinsfile', "stage('t') {\n  sh '''\n    npm test\n  '''\n}\n");
    expect(jf?.runs[0].kinds).toContain('test');
    const wf = 'on: workflow_run\njobs:\n  a:\n    steps:\n      - uses: actions/cache@v4\n        with:\n          ref: ${{ github.event.workflow_run.head_sha }}\n';
    expect(parseGithubWorkflow('w.yml', wf).untrustedCheckout).toBeNull();
  });

  it('flags gh pr checkout inside a run block', { timeout: 20000 }, () => {
    const wf = (on: string) => `on: ${on}\njobs:\n  a:\n    steps:\n      - run: |\n          gh pr checkout \${{ github.event.pull_request.number }}\n          npm test\n`;
    expect(parseGithubWorkflow('w.yml', wf('pull_request_target')).untrustedCheckout).toEqual({ line: 6 });
    expect(parseGithubWorkflow('w.yml', wf('pull_request')).untrustedCheckout).toBeNull();
  });

  it('flags a PR ref checked out by number', { timeout: 20000 }, () => {
    const wf = 'on: pull_request_target\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: refs/pull/${{ github.event.pull_request.number }}/merge\n';
    expect(parseGithubWorkflow('w.yml', wf).untrustedCheckout).not.toBeNull();
  });

  it('flags a git fetch or checkout of a variable ref', { timeout: 20000 }, () => {
    const wf = (cmd: string) => `on: pull_request_target\njobs:\n  a:\n    steps:\n      - run: |\n          ${cmd}\n`;
    expect(parseGithubWorkflow('w.yml', wf('git fetch origin pull/$PR/head')).untrustedCheckout).not.toBeNull();
    expect(parseGithubWorkflow('w.yml', wf('git checkout $PR_SHA')).untrustedCheckout).not.toBeNull();
    expect(parseGithubWorkflow('w.yml', wf('git checkout main')).untrustedCheckout).toBeNull();
  });

  it('reads a repository gate', { timeout: 20000 }, () => {
    const t = "on: push\njobs:\n  a:\n    if: github.repository == 'acme/app'\n    steps: []\n";
    expect(parseGithubWorkflow('w.yml', t).gatedTo).toBe('acme/app');
  });

  it('takes services only from a job that runs tests', { timeout: 20000 }, () => {
    const t = 'on: push\njobs:\n  deploy:\n    steps:\n      - run: docker compose up -d\n'
      + '  test:\n    services:\n      db:\n        image: postgres:18\n    steps:\n      - run: pytest\n';
    expect(parseGithubWorkflow('w.yml', t).services).toEqual([{ image: 'postgres:18', line: 9, job: 'test' }]);
  });

  it('follows an npm script that starts compose before the test step', { timeout: 20000 }, () => {
    const t = 'on: push\njobs:\n  t:\n    steps:\n      - run: npm run dx:up\n      - run: npm test\n';
    const read = (p: string) => (p === 'package.json' ? JSON.stringify({ scripts: { 'dx:up': 'docker compose up -d' } }) : null);
    expect(parseGithubWorkflow('w.yml', t, read).services).toEqual([{ image: 'compose', line: 5, job: 't' }]);
  });

  it('classifies dotnet test and npm install', { timeout: 20000 }, () => {
    const wf = (c: string) => `on: push\njobs:\n  a:\n    steps:\n      - run: ${c}\n`;
    expect(parseGithubWorkflow('w.yml', wf('dotnet test')).runs[0].kinds).toContain('test');
    expect(parseGithubWorkflow('w.yml', wf('npm install')).runs[0].kinds).toContain('npm-install');
    expect(parseGithubWorkflow('w.yml', wf('npm ci')).runs[0].kinds).not.toContain('npm-install');
  });
});

describe('detect-ci gitlab script forms', () => {
  const kinds = (t: string) => parseGitlabCi('.gitlab-ci.yml', t).runs.flatMap((r) => r.kinds);
  it('reads a string script', { timeout: 20000 }, () => {
    expect(kinds('test:\n  script: npm test\n')).toContain('test');
  });

  it('reads a block script with the line of each command', { timeout: 20000 }, () => {
    const runs = parseGitlabCi('.gitlab-ci.yml', 'test:\n  script: |\n    npm ci\n    npm test\n').runs;
    expect(runs.find((r) => r.kinds.includes('test'))?.line).toBe(4);
  });

  it('reads before_script and the list form', { timeout: 20000 }, () => {
    const k = kinds('test:\n  before_script:\n    - npm audit --audit-level=high\n  script:\n    - npm test\n');
    expect(k).toContain('audit');
    expect(k).toContain('test');
  });

  const svc = (t: string) => parseGitlabCi('.gitlab-ci.yml', t).services;
  it('ignores services in a job that runs no tests', { timeout: 20000 }, () => {
    expect(svc('deploy:\n  services:\n    - postgres:16\n  script:\n    - ./deploy.sh\n')).toEqual([]);
  });

  it('counts a services entry in a test job', { timeout: 20000 }, () => {
    const s = svc('test:\n  services:\n    - postgres:16\n  script:\n    - npm test\n');
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ image: 'postgres:16', job: 'test' });
  });

  it('applies default services to a test job', { timeout: 20000 }, () => {
    const s = svc('default:\n  services:\n    - mongo:7\ntest:\n  script:\n    - npm test\n');
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ image: 'mongo:7' });
  });
});
