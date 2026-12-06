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
});
