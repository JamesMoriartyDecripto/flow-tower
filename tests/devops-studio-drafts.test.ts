import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draftGaps } from '../examples/devops-studio/scripts/check-drafts.mjs';

const script = 'examples/devops-studio/scripts/check-drafts.mjs';

let root: string;
let workspace: string;
let drafts: string;

function draft(rel: string, text: string) {
  const file = join(drafts, rel);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, text);
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'check-drafts-'));
  workspace = join(root, 'workspace');
  drafts = join(root, 'drafts');
  mkdirSync(join(workspace, 'ops', 'runbooks'), { recursive: true });
  writeFileSync(join(workspace, 'ops', 'runbooks', 'restore.md'), '# restore\n');
  mkdirSync(drafts, { recursive: true });
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('devops-studio drafts', () => {
  it('passes a script that points to a runbook in the repo', { timeout: 20000 }, () => {
    draft('ops/scripts/deploy.sh', '#!/bin/sh\necho see runbooks/restore\n');
    expect(draftGaps(drafts, workspace)).toEqual([]);
  });

  it('reports a runbook no repo and no draft has, with its line', { timeout: 20000 }, () => {
    draft('ops/scripts/deploy.sh', '#!/bin/sh\necho start\necho see runbooks/database-changes\n');
    expect(draftGaps(drafts, workspace)).toEqual([
      'ops/scripts/deploy.sh:3: points to runbooks/database-changes, which no repo and no draft has',
    ]);
  });

  it('ignores absolute paths, URLs and variable paths', { timeout: 20000 }, () => {
    draft(
      'ops/scripts/deploy.sh',
      '#!/bin/sh\ncp x /etc/systemd/system/x.service\ncurl https://example.com/a/b.md\nmkdir -p "${BASE}/releases/x"\n',
    );
    expect(draftGaps(drafts, workspace)).toEqual([]);
  });

  it('reports a clone into a folder no earlier step clears', { timeout: 20000 }, () => {
    draft('ops/scripts/deploy.sh', '#!/bin/sh\ngit clone "$url" "$dir"\n');
    expect(draftGaps(drafts, workspace)).toEqual([
      'ops/scripts/deploy.sh:2: git clone into "$dir" fails when the script runs again',
    ]);
  });

  it('passes a clone when an earlier rm -rf clears the folder', { timeout: 20000 }, () => {
    draft('ops/scripts/deploy.sh', '#!/bin/sh\nrm -rf "$dir"\ngit clone "$url" "$dir"\n');
    expect(draftGaps(drafts, workspace)).toEqual([]);
  });

  it('reports mkdir without -p and passes mkdir -p', { timeout: 20000 }, () => {
    draft('ops/scripts/deploy.sh', '#!/bin/sh\nmkdir "$BASE/releases"\n');
    expect(draftGaps(drafts, workspace)).toEqual([
      'ops/scripts/deploy.sh:2: mkdir without -p fails when the folder exists',
    ]);
    draft('ops/scripts/deploy.sh', '#!/bin/sh\nmkdir -p "$BASE/releases"\n');
    expect(draftGaps(drafts, workspace)).toEqual([]);
  });

  it('checks a Markdown draft for references but not for the shell rules', { timeout: 20000 }, () => {
    draft('ops/notes.md', 'Run `git clone "$url" "$dir"` and see runbooks/missing-page here\n');
    expect(draftGaps(drafts, workspace)).toEqual([
      'ops/notes.md:1: points to runbooks/missing-page, which no repo and no draft has',
    ]);
  });

  it('exits 0 on a clean folder and 1 with gaps', { timeout: 20000 }, () => {
    const clean = join(root, 'clean');
    mkdirSync(join(clean, 'ops'), { recursive: true });
    writeFileSync(join(clean, 'ops', 'a.md'), 'nothing here\n');
    const ok = spawnSync(process.execPath, [script, clean, workspace], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('drafts ok');

    const bad = spawnSync(process.execPath, [script, drafts, workspace], { encoding: 'utf8' });
    expect(bad.status).toBe(1);
    expect(bad.stdout).toMatch(/drafts: \d+ gaps/);
  });

  describe('Node service setup', () => {
    beforeAll(() => {
      // Earlier cases leave drafts behind; these cases need a folder with only their own drafts.
      rmSync(drafts, { recursive: true, force: true });
      mkdirSync(drafts, { recursive: true });
      const api = join(workspace, 'api');
      mkdirSync(join(api, 'prisma'), { recursive: true });
      writeFileSync(
        join(api, 'package.json'),
        JSON.stringify({
          name: 'api',
          main: 'dist/index.js',
          scripts: { build: 'tsc' },
          devDependencies: { prisma: '^6.0.0', typescript: '^5.0.0' },
        }),
      );
      writeFileSync(join(api, '.gitignore'), 'node_modules/\ndist/\n');
      writeFileSync(
        join(api, 'prisma', 'schema.prisma'),
        'generator client {\n  provider = "prisma-client-js"\n}\n\ngenerator erd {\n  provider = "prisma-erd-generator"\n}\n',
      );
      writeFileSync(
        join(api, 'prisma', 'schema.audit.prisma'),
        'generator client {\n  provider = "prisma-client-js"\n}\n',
      );
    });

    it('reports a prisma generate, build and audit schema gap for the api', { timeout: 20000 }, () => {
      draft('ops/scripts/deploy.sh', '#!/bin/sh\n(cd api && npm ci --omit=dev && npx prisma generate)\n');
      expect(draftGaps(drafts, workspace)).toEqual([
        'ops/scripts/deploy.sh: api starts from dist/, which git ignores, and the draft never runs npm run build',
        'ops/scripts/deploy.sh: api/prisma/schema.audit.prisma is never generated',
        'ops/scripts/deploy.sh:2: npx prisma after an install without devDependencies: prisma is a devDependency of api',
        'ops/scripts/deploy.sh:2: prisma generate runs every generator of api/prisma/schema.prisma (client, erd): name the one the service needs with --generator',
      ]);
    });

    it('reports a tsc bin after an install without devDependencies as typescript', { timeout: 20000 }, () => {
      draft('ops/scripts/deploy.sh', '#!/bin/sh\ncd api\nnpm ci --production\nnpx tsc\n');
      expect(draftGaps(drafts, workspace)).toEqual([
        'ops/scripts/deploy.sh: api starts from dist/, which git ignores, and the draft never runs npm run build',
        'ops/scripts/deploy.sh:4: npx tsc after an install without devDependencies: typescript is a devDependency of api',
      ]);
    });

    it('passes a setup that installs devDependencies, names generators and builds', { timeout: 20000 }, () => {
      draft(
        'ops/scripts/deploy.sh',
        '#!/bin/sh\n(cd api && npm ci && npx prisma generate --generator client && npx prisma generate --schema prisma/schema.audit.prisma && npm run build)\n',
      );
      expect(draftGaps(drafts, workspace)).toEqual([]);
    });

    it('ignores a draft that does not name the api', { timeout: 20000 }, () => {
      draft('ops/scripts/deploy.sh', '#!/bin/sh\nnpm ci --omit=dev\nnpx prisma generate\n');
      expect(draftGaps(drafts, workspace)).toEqual([]);
    });
  });
});
