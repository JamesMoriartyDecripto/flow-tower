import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inventoryRepo } from '../examples/devops-studio/scripts/inventory.mjs';
import { detectPlatform } from '../examples/devops-studio/scripts/detect-platform.mjs';
import { PLATFORM_SIGNALS } from '../examples/devops-studio/scripts/platform-signals.mjs';

const put = (root: string, rel: string, text: string) => {
  mkdirSync(join(root, rel, '..'), { recursive: true });
  writeFileSync(join(root, rel), text);
};

describe('platform signals in test paths', () => {
  it('ignores a text signal under a test path', { timeout: 20000 }, () => {
    const text = '{ "dependencies": { "@modelcontextprotocol/sdk": "1.0.0" } }';
    const steps = (path: string) => detectPlatform([{ path, read: () => text }]).map((h) => h.step);
    expect(steps('e2e/package.json')).not.toContain('mcp-server');
    expect(steps('package.json')).toContain('mcp-server');
  });
});

describe('platform signals', () => {
  it('finds the steps a repo is on', { timeout: 20000 }, () => {
    const root = mkdtempSync(join(tmpdir(), 'plat-'));
    put(root, 'fly.toml', 'app = "x"\n');
    put(root, 'Dockerfile', 'FROM node:22\n');
    put(root, 'k8s/web.yaml', 'apiVersion: apps/v1\nkind: Deployment\nspec:\n  ingressClassName: nginx\n');
    put(root, 'main.tf', 'terraform {\n  backend "s3" {}\n}\nresource "aws_db_instance" "db" {}\n');
    put(root, 'package.json', '{\n "dependencies": {\n  "pino": "1",\n  "@opentelemetry/api": "1"\n }\n}\n');
    put(root, 'node_modules/x/fly.toml', '');
    put(root, 'real/Caddyfile', 'x');
    symlinkSync(join(root, 'real/Caddyfile'), join(root, 'Caddyfile'));
    const got = inventoryRepo(root).platform;
    const pairs = got.filter((h) => !h.path.startsWith('real/')).map((h) => `${h.card} ${h.step}`);
    expect(pairs).toEqual([
      'DATA-HOSTING managed-db',
      'IAC-STATE remote-state',
      'IAC-TOOLS terraform',
      'OBS-LOGS structured-logger',
      'OBS-TRACING opentelemetry',
      'RUN-CONTAINERS image',
      'RUN-K8S ingress-nginx-retired',
      'RUN-K8S manifests',
      'RUN-WHERE paas',
    ]);
    const line = (card: string, step: string) => got.find((h) => h.card === card && h.step === step)?.line;
    expect(line('RUN-K8S', 'manifests')).toBe(2);
    expect(line('RUN-K8S', 'ingress-nginx-retired')).toBe(4);
    expect(line('IAC-STATE', 'remote-state')).toBe(2);
    expect(line('DATA-HOSTING', 'managed-db')).toBe(4);
    expect(line('OBS-TRACING', 'opentelemetry')).toBe(4);
    expect(line('RUN-WHERE', 'paas')).toBeNull();
    expect(got.some((h) => h.path.startsWith('node_modules'))).toBe(false);
  });

  it('ignores node_modules', { timeout: 20000 }, () => {
    const hits = detectPlatform([{ path: 'node_modules/a/fly.toml', read: () => '' }]);
    expect(hits).toEqual([]);
  });

  it('uses only card ids from the Index', { timeout: 20000 }, () => {
    const md = readFileSync('examples/devops-studio/cards/README.md', 'utf8');
    const ids = new Set([...md.matchAll(/^\| \[([A-Z0-9-]+)\]/gm)].map((m) => m[1]));
    for (const s of PLATFORM_SIGNALS) expect(ids.has(s.card), s.card).toBe(true);
  });

  it('finds email, files and API steps', { timeout: 20000 }, () => {
    const root = mkdtempSync(join(tmpdir(), 'plat-'));
    put(root, 'package.json', JSON.stringify({ dependencies: { nodemailer: '1', '@aws-sdk/client-s3': '1', multer: '1', 'express-rate-limit': '1', '@modelcontextprotocol/sdk': '1' } }, null, 1));
    put(root, 'openapi.yaml', 'openapi: 3.0.0\n');
    const pairs = inventoryRepo(root).platform.map((h) => `${h.card} ${h.step}`);
    for (const p of ['TOPO-EMAIL email-provider', 'DATA-FILES object-storage', 'DATA-FILES local-uploads', 'SEC-API rate-limit', 'SEC-API mcp-server', 'SEC-API api-spec']) expect(pairs).toContain(p);
  });

  it('matches backup tools only as commands and db images only outside CI', { timeout: 20000 }, () => {
    const steps = (rel: string, text: string) => {
      const root = mkdtempSync(join(tmpdir(), 'plat-'));
      put(root, rel, text);
      return inventoryRepo(root).platform.map((h) => `${h.card} ${h.step}`);
    };
    expect(steps('bots.yml', "- regex: 'nuhk|borg|altavista'\n")).not.toContain('DATA-BACKUPS backup-job');
    expect(steps('backup.sh', 'borg create ::{now} /srv\n')).toContain('DATA-BACKUPS backup-job');
    expect(steps('.github/workflows/ci.yml', 'services:\n  db:\n    image: postgres:16\n').some((p) => p.startsWith('DATA-HOSTING'))).toBe(false);
    expect(steps('compose.yml', 'services:\n  db:\n    image: postgres:16\n')).toContain('DATA-HOSTING db-container');
  });

  it('finds an edge proxy configured by container labels', { timeout: 20000 }, () => {
    const root = mkdtempSync(join(tmpdir(), 'plat-'));
    put(root, 'compose.yml', 'services:\n  api:\n    image: x\n    labels:\n      - traefik.http.routers.api.rule=Host(`api.example.com`)\n');
    const hit = inventoryRepo(root).platform.find((h) => h.card === 'TOPO-EDGE' && h.step === 'proxy');
    expect(hit?.line).toBe(5);
    const plain = mkdtempSync(join(tmpdir(), 'plat-'));
    put(plain, 'compose.yml', 'services:\n  api:\n    image: x\n');
    expect(inventoryRepo(plain).platform.some((h) => h.step === 'proxy')).toBe(false);
  });
});
