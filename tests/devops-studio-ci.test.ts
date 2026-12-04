import { describe, it, expect } from 'vitest';
import { parseGithubWorkflow, redactCommand } from '../examples/devops-studio/scripts/detect-ci.mjs';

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

describe('detect-ci github', () => {
  it('reads the main facts', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('.github/workflows/ci.yml', MAIN);
    expect(f.triggers).toEqual(['pull_request']);
    expect(f.permissions).toBe('top');
    expect(f.uses.map((u) => u.pinned)).toEqual([false, true]);
    expect(f.environments).toEqual([{ name: 'production', line: 7 }]);
    expect(f.secrets).toEqual(['DEPLOY_KEY']);
    expect(f.runs).toEqual([{ text: 'npm ci', line: 15 }, { text: 'npm test', line: 16 }]);
    expect(f.services).toEqual([{ image: 'mongo:7', line: 10 }]);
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

  it('redacts credentials in commands', { timeout: 20000 }, () => {
    expect(redactCommand('curl -H "Authorization: Bearer abcdef123456"')).not.toContain('abcdef123456');
    expect(redactCommand('mongodb://u:p@h/db')).toBe('mongodb://***@h/db');
    expect(redactCommand('npm publish --token xyz')).toBe('npm publish --token ***');
    expect(redactCommand(`echo ${'a1'.repeat(20)}`)).toBe('echo ***');
    expect(redactCommand('echo ${{ secrets.X }}')).toBe('echo ${{ secrets.X }}');
  });

  it('masks quoted credentials whole and keeps references', { timeout: 20000 }, () => {
    expect(redactCommand('x --password "my secret"')).toBe('x --password ***');
    expect(redactCommand("x --token 'abc def'")).toBe('x --token ***');
    expect(redactCommand('PASSWORD="x y" run')).toBe('PASSWORD=*** run');
    expect(redactCommand('mysql -p "pw"')).toBe('mysql -p ***');
    expect(redactCommand('token="ab cd"')).toBe('token=***');
    expect(redactCommand('x --token "${{ secrets.T }}"')).toBe('x --token "${{ secrets.T }}"');
  });

  it('keeps a Bearer token out of the facts', { timeout: 20000 }, () => {
    const f = parseGithubWorkflow('w.yml', 'on: push\njobs:\n  a:\n    steps:\n      - run: curl -H "Authorization: Bearer s3cretTok"\n');
    expect(JSON.stringify(f)).not.toContain('s3cretTok');
  });
});
