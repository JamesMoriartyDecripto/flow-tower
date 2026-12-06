import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readerGaps } from '../examples/devops-studio/scripts/check-reader.mjs';

const script = join(__dirname, '../examples/devops-studio/scripts/check-reader.mjs');
const template = ['## In one page', '', '## Launch plan', '', '### Today', '', '## Glossary', ''].join('\n');
const passing = [
  '## In one page',
  '',
  'The launch is **yes if** the restore test passes.',
  '',
  '## Launch plan',
  '',
  '### Today',
  '',
  '## Glossary',
  '',
  '- **RPO**: how much data may be lost, in time.',
  '',
].join('\n');

let dir: string;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'reader-')); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('check-reader.mjs', () => {
  it('passes a report with every heading, a plain first page and a defined abbreviation', { timeout: 20000 }, () => {
    expect(readerGaps(passing, template)).toEqual([]);
  });

  it('names a missing section by its heading line', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', '### Yesterday');
    expect(readerGaps(report, template)).toEqual(['missing section: ### Today']);
  });

  it('names internal codes on the first page in order', { timeout: 20000 }, () => {
    const report = passing.replace('The launch is', 'See R-126, gate G9 and row 25. The launch is');
    expect(readerGaps(report, template)).toEqual([
      'first page: internal code R-126',
      'first page: internal code G9',
      'first page: internal code row 25',
    ]);
  });

  it('reports one undefined abbreviation, with its plural folded in', { timeout: 20000 }, () => {
    const report = passing.replace('## Launch plan', 'RPO and MFAs matter.\n\n## Launch plan');
    expect(readerGaps(report, template)).toEqual(['glossary: MFA is not defined']);
  });

  it('drops trailing digits before checking an abbreviation', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', 'Check DOP12 first.\n\n### Today');
    expect(readerGaps(report, template)).toEqual(['glossary: DOP is not defined']);
  });

  it('ignores abbreviations inside a fence or a code span', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', '`MFA` is in code.\n\n```\nDOP12 in a block\n```\n\n### Today');
    expect(readerGaps(report, template)).toEqual([]);
  });

  it('prints readable and exits 0 for a passing report', { timeout: 20000 }, () => {
    const report = join(dir, 'pass.md');
    const tpl = join(dir, 'template.md');
    writeFileSync(report, passing);
    writeFileSync(tpl, template);
    const r = spawnSync(process.execPath, [script, report, '--template', tpl], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('readable');
  });
});
