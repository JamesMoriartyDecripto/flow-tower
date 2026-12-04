import { describe, it, expect } from 'vitest';
import { parseGithubWorkflow } from '../examples/devops-studio/scripts/detect-ci.mjs';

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
});
