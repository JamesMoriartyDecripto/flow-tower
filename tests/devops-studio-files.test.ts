import { describe, it, expect } from 'vitest';
import {
  manifests, dockerfiles, iac, envFiles, guessRoles, migrationsInfo, loggingLibs, testSuites,
} from '../examples/devops-studio/scripts/detect-files.mjs';

const reader = (files: Record<string, string>) => (p: string) => files[p] ?? null;

describe('devops-studio file facts, round 3', () => {
  it('counts pyproject dependencies with extras', { timeout: 20000 }, () => {
    const text = '[project]\ndependencies = [\n "fastapi[standard]<1.0.0,>=0.114.2",\n "uvicorn[standard]",\n "pydantic"\n]\n';
    expect(manifests(['pyproject.toml'], reader({ 'pyproject.toml': text }))[0]?.dependencies).toBe(3);
  });
  it('guesses service for hono even with exports', { timeout: 20000 }, () => {
    const files = { 'package.json': JSON.stringify({ dependencies: { hono: '4' }, exports: './dist/index.js' }) };
    const read = reader(files);
    const roles = guessRoles({ relPaths: ['package.json'], read, manifests: manifests(['package.json'], read), iac: [] });
    expect(roles).toContain('service');
    expect(roles).not.toContain('library');
  });
  it('finds go logging modules', { timeout: 20000 }, () => {
    const mod = 'module x\n\nrequire (\n\tgithub.com/sirupsen/logrus v1.9.3\n\tgo.uber.org/zap v1.27.0\n)\n';
    expect(loggingLibs(['go.mod'], reader({ 'go.mod': mod }))).toEqual(expect.arrayContaining(['logrus', 'zap']));
  });
  it('finds a pytest suite from conftest.py', { timeout: 20000 }, () => {
    const files = { 'backend/tests/conftest.py': '', 'pyproject.toml': '[project]\nname = "x"\n' };
    const suites = testSuites(Object.keys(files), reader(files)).filter((s) => s.command === 'pytest');
    expect(suites).toHaveLength(1);
  });
});

describe('devops-studio dockerfile user per stage', () => {
  const user = (text: string) => dockerfiles(['Dockerfile'], reader({ Dockerfile: text }))[0];
  it('does not carry a build stage user into the final stage', { timeout: 20000 }, () => {
    expect(user('FROM node:20 AS build\nUSER node\nRUN npm ci\nFROM node:20-slim\nCOPY --from=build /app /app\nCMD ["node","app.js"]\n')?.user).toBeNull();
  });
  it('inherits the user of a referenced stage', { timeout: 20000 }, () => {
    const d = user('FROM node:20 AS base\nUSER node\nFROM base\nCMD ["node","app.js"]\n');
    expect(d?.user).toBe('node');
    expect(d?.userLine).toBe(2);
  });
  it('resolves ARG values in USER', { timeout: 20000 }, () => {
    expect(user('ARG APP_USER=app\nFROM node:20\nUSER ${APP_USER}\n')?.user).toBe('app');
  });
});

describe('devops-studio file facts', () => {
  it('counts dependencies, finds the lockfile and guesses service', { timeout: 20000 }, () => {
    const files = {
      'package.json': JSON.stringify({ dependencies: { express: '1', mongoose: '1', pino: '1' }, devDependencies: { jest: '1' } }),
      'package-lock.json': '{}',
    };
    const paths = Object.keys(files);
    const read = reader(files);
    const m = manifests(paths, read);
    expect(m[0]?.dependencies).toBe(4);
    expect(m[0]?.lockfile).toBe('package-lock.json');
    expect(guessRoles({ relPaths: paths, read, manifests: m, iac: [] })).toContain('service');
  });

  it('reports no dependencies and no lockfile', { timeout: 20000 }, () => {
    const m = manifests(['package.json'], reader({ 'package.json': '{}' }));
    expect(m[0]?.dependencies).toBe(0);
    expect(m[0]?.lockfile).toBeNull();
  });

  it('gives no lockfile to an unpinned requirements.txt', { timeout: 20000 }, () => {
    const m = manifests(['requirements.txt'], reader({ 'requirements.txt': 'flask\nrequests==2.0\n' }));
    expect(m[0]?.lockfile).toBeNull();
  });

  it('reads Dockerfile pins and the last USER', { timeout: 20000 }, () => {
    const text = `FROM node:22-alpine AS build\nFROM node:22-alpine@sha256:${'a'.repeat(64)}\nUSER node\n`;
    const d = dockerfiles(['Dockerfile'], reader({ Dockerfile: text }));
    expect(d[0]?.from.map((f) => f.pinned)).toEqual(['tag', 'digest']);
    expect(d[0]?.user).toBe('node');
  });

  it('treats env.sample and app.env.example as examples', { timeout: 20000 }, () => {
    const out = envFiles(['podman/env.sample', 'app.env.example', '.env.example'], '');
    expect(out.map((e) => e.example)).toEqual([true, true, true]);
  });

  it('does not count a tag without a version as pinned', { timeout: 20000 }, () => {
    const d = dockerfiles(['Dockerfile'], reader({ Dockerfile: 'FROM node:alpine\nFROM node:20-alpine\n' }));
    expect(d[0]?.from.map((f) => f.pinned)).toEqual(['none', 'tag']);
  });

  it('resolves ARG values in the FROM image', { timeout: 20000 }, () => {
    const pin = (text: string) => dockerfiles(['Dockerfile'], reader({ Dockerfile: text }))[0]?.from[0]?.pinned;
    expect(pin('ARG NODE_VERSION=20\nFROM node:${NODE_VERSION}-alpine')).toBe('tag');
    expect(pin('ARG NODE_VERSION=lts\nFROM node:${NODE_VERSION}-alpine')).toBe('none');
    expect(pin('ARG BASE\nFROM ${BASE}')).toBe('arg');
    expect(pin('FROM node:alpine')).toBe('none');
    expect(pin('FROM node:20-alpine')).toBe('tag');
  });

  it('reads a terraform folder', { timeout: 20000 }, () => {
    const files = {
      'infra/main.tf': 'terraform {\n  backend "s3" {\n    use_lockfile = true\n  }\n  encryption {\n  }\n}\n',
      'infra/.terraform.lock.hcl': '',
    };
    const r = iac(Object.keys(files), reader(files));
    expect(r[0]?.lockfile).toBe('infra/.terraform.lock.hcl');
    expect(r[0]?.backend).toMatchObject({ locking: true, encryption: true });
  });

  it('marks .env ignored through .gitignore', { timeout: 20000 }, () => {
    expect(envFiles(['.env'], '.env\n')[0]?.ignored).toBe(true);
    expect(envFiles(['.env'], 'node_modules/\n')[0]?.ignored).toBe(false);
  });

  it('guesses mcp-server and service', { timeout: 20000 }, () => {
    const files = { 'package.json': JSON.stringify({ dependencies: { '@modelcontextprotocol/sdk': '1' } }) };
    const read = reader(files);
    const m = manifests(['package.json'], read);
    const roles = guessRoles({ relPaths: ['package.json'], read, manifests: m, iac: [] });
    expect(roles).toEqual(expect.arrayContaining(['mcp-server', 'service']));
  });

  it('records providers on terraform folders', { timeout: 20000 }, () => {
    const files = { 'a/main.tf': 'provider "aws" {}', 'b/main.tf': 'resource "x" "y" {}' };
    const out = iac(Object.keys(files), reader(files));
    expect(out.map((i) => i.providers)).toEqual([true, false]);
  });
  it('marks a terraform folder of monitoring providers only', { timeout: 20000 }, () => {
    const tf = (src: string) => ({ 'm/main.tf': `terraform { required_providers { p = { source = "${src}" } } }` });
    const mon = tf('checkly/checkly');
    const aws = tf('hashicorp/aws');
    expect(iac(Object.keys(mon), reader(mon))[0].monitoringOnly).toBe(true);
    expect(iac(Object.keys(aws), reader(aws))[0].monitoringOnly).toBeUndefined();
  });
  it('computes ignored for every env file with negations', { timeout: 20000 }, () => {
    const out = envFiles(['.env', '.env.example'], '.env*\n!.env.example\n');
    expect(out).toEqual([{ path: '.env', ignored: true, example: false }, { path: '.env.example', ignored: false, example: true }]);
  });
  it('a migrate npm script alone does not mark migrations ignored', { timeout: 20000 }, () => {
    const files = { 'package.json': JSON.stringify({ scripts: { migrate: 'x' } }), 'scripts/migrations/001.js': '' };
    expect(migrationsInfo(Object.keys(files), '', reader(files)).ignored).toBe(false);
  });
  it('a .gitignore listing the migrations folder marks it ignored', { timeout: 20000 }, () => {
    const files = { 'scripts/migrations/001.js': '' };
    expect(migrationsInfo(Object.keys(files), 'scripts/migrations/\n', reader(files)).ignored).toBe(true);
  });
});
