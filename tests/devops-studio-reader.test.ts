import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readerGaps, readerScores } from '../examples/devops-studio/scripts/check-reader.mjs';

const script = join(__dirname, '../examples/devops-studio/scripts/check-reader.mjs');
const template = ['## In one page', '', '## Launch plan', '', '### Today', '', '## Glossary', ''].join('\n');
const passing = [
  '## In one page',
  '',
  'The launch is **yes if** the restore test passes.',
  '',
  '## Launch plan',
  '',
  '| # | Step | Done when |',
  '| --- | --- | --- |',
  '| 1 | Restore drill | restore timed and counts match |',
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

  it('passes a launch-plan table with the Done when cell filled', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', '| # | Step | Done when |\n| --- | --- | --- |\n| 1 | Restore the backup | The restore test passes |\n\n### Today');
    expect(readerGaps(report, template)).toEqual([]);
  });

  it('names a launch-plan table without the Done when column', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', '| # | Step |\n| --- | --- |\n| 1 | Restore the backup |\n\n### Today');
    expect(readerGaps(report, template)).toEqual(['launch plan: a table has no "Done when" column']);
  });

  it('names a launch-plan row whose Done when cell is a dash', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', '| # | Step | Done when |\n| --- | --- | --- |\n| 1 | Restore | Test passes |\n| 2 | Alert | Page works |\n| 3 | Rotate keys | — |\n\n### Today');
    expect(readerGaps(report, template)).toEqual(['launch plan row 3: no "Done when"']);
  });

  it('passes a group label row with empty cells beside a filled step row', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', '| # | Step | Done when |\n| --- | --- | --- |\n| **Launch gate** | | |\n| 1 | Restore | Test passes |\n\n### Today');
    expect(readerGaps(report, template)).toEqual([]);
  });

  it('names a step row with other cells filled but Done when empty', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', '| # | Step | Done when |\n| --- | --- | --- |\n| **Launch gate** | | |\n| 1 | Restore | |\n\n### Today');
    expect(readerGaps(report, template)).toEqual(['launch plan row 1: no "Done when"']);
  });

  it('scores a reader from the last line and passes at 8 with nothing wrong', { timeout: 20000 }, () => {
    const text = 'First reaction\n\nScore: 8/10 · unclear: 2 · wrong: 0 · not answered: 0';
    const [founder] = readerScores({ founder: text });
    expect(founder).toEqual({ reader: 'founder', score: 8, unclear: 2, wrong: 0, notAnswered: 0, pass: true });
  });

  it('does not pass a 9 out of 10 reader with a wrong statement', { timeout: 20000 }, () => {
    const [, cto] = readerScores({ cto: 'Score: 9/10 · unclear: 0 · wrong: 1 · not answered: 0' });
    expect(cto.pass).toBe(false);
  });

  it('gives a null score for a text with no score line', { timeout: 20000 }, () => {
    const [founder] = readerScores({ founder: 'No line here.' });
    expect(founder.score).toBeNull();
    expect(founder.pass).toBe(false);
  });

  it('exits 1 and names the reader whose file is missing', { timeout: 20000 }, () => {
    const readers = join(dir, 'readers');
    mkdirSync(readers);
    writeFileSync(join(readers, 'founder.md'), 'Score: 8/10 · unclear: 0 · wrong: 0 · not answered: 0');
    writeFileSync(join(readers, 'developer.md'), 'Score: 8/10 · unclear: 0 · wrong: 0 · not answered: 0');
    const r = spawnSync(process.execPath, [script, '--readers', readers], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('reader cto: no score line');
  });

  it('passes a card code defined whole in the Glossary', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', 'Owned by SEC-SECRETS.\n\n### Today').replace('- **RPO**', '- **SEC-SECRETS**: secret handling.\n- **RPO**');
    expect(readerGaps(report, template)).toEqual([]);
  });

  it('names an undefined card code as one term, not its parts', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', 'Owned by SEC-SECRETS.\n\n### Today');
    expect(readerGaps(report, template)).toEqual(['glossary: SEC-SECRETS is not defined']);
  });

  it('reads a three-part card code as one term', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', 'Alerts in OBS-ALERTS-SLO.\n\n### Today');
    expect(readerGaps(report, template)).toEqual(['glossary: OBS-ALERTS-SLO is not defined']);
  });

  it('gives no glossary gap for a code whose part starts with a digit', { timeout: 20000 }, () => {
    const report = passing.replace('### Today', 'See R-126 first.\n\n### Today');
    expect(readerGaps(report, template)).toEqual([]);
  });

  describe('diagrams under a heading', () => {
    const flow = ['```mermaid', '%% the tools', 'flowchart LR', '  A --> B', '```'].join('\n');
    const gantt = ['```mermaid', 'gantt', '  title Plan', '```'].join('\n');
    const diagramTemplate = ['### Tools map', '', flow, '', '## Glossary', ''].join('\n');
    // A launch plan with a Done when cell keeps the launch-plan check out of these cases.
    const diagramReport = (body: string) => ['### Tools map', '', body, '', '## Launch plan', '', '| # | Step | Done when |', '| --- | --- | --- |', '| 1 | Restore drill | restore timed |', '', '## Glossary', '', '- **RPO**: lost data.', ''].join('\n');

    it('passes a section whose report draws the same diagram kind', { timeout: 20000 }, () => {
      expect(readerGaps(diagramReport(flow), diagramTemplate)).toEqual([]);
    });

    it('names a section whose report has only a table', { timeout: 20000 }, () => {
      expect(readerGaps(diagramReport('| Tool | Use |\n| --- | --- |\n| Git | Code |'), diagramTemplate)).toEqual(['### Tools map: no flowchart diagram']);
    });

    it('names a section whose report draws a gantt where the template has a flowchart', { timeout: 20000 }, () => {
      expect(readerGaps(diagramReport(gantt), diagramTemplate)).toEqual(['### Tools map: no flowchart diagram']);
    });

    it('asks for nothing from a template section with no fence', { timeout: 20000 }, () => {
      const plain = ['### Tools map', '', 'Text only.', '', '## Glossary', ''].join('\n');
      expect(readerGaps(diagramReport('| Tool |'), plain)).toEqual([]);
    });
  });

  describe('template and readers together', () => {
    const passLine = 'Score: 9/10 · unclear: 0 · wrong: 0 · not answered: 0';
    const writeReport = (name: string, text: string) => {
      const path = join(dir, name);
      writeFileSync(path, text);
      return path;
    };
    const writeReaders = (name: string, scores: Record<string, string>) => {
      const readers = join(dir, name);
      mkdirSync(readers);
      for (const [reader, line] of Object.entries(scores)) writeFileSync(join(readers, `${reader}.md`), line);
      return readers;
    };

    it('exits 0 for a passing report and three passing readers', { timeout: 20000 }, () => {
      const report = writeReport('full-pass.md', passing);
      const tpl = writeReport('full-template.md', template);
      const readers = writeReaders('full-readers', { founder: passLine, cto: passLine, developer: passLine });
      const r = spawnSync(process.execPath, [script, report, '--template', tpl, '--readers', readers], { encoding: 'utf8' });
      expect(r.status).toBe(0);
      expect(r.stdout.trim().split('\n').at(-1)).toBe('readable');
    });

    it('exits 1 and prints the line of a reader at 7 out of 10', { timeout: 20000 }, () => {
      const report = writeReport('low-pass.md', passing);
      const tpl = writeReport('low-template.md', template);
      const low = 'Score: 7/10 · unclear: 2 · wrong: 0 · not answered: 0';
      const readers = writeReaders('low-readers', { founder: passLine, cto: low, developer: passLine });
      const r = spawnSync(process.execPath, [script, report, '--template', tpl, '--readers', readers], { encoding: 'utf8' });
      expect(r.status).toBe(1);
      expect(r.stdout).toContain('reader cto: 7/10, wrong 0, not answered 0: below the bar');
      expect(r.stdout.trim().split('\n').at(-1)).toBe('not readable: 1 gaps');
    });

    it('accepts --readers before --template with the same result', { timeout: 20000 }, () => {
      const report = writeReport('order-pass.md', passing);
      const tpl = writeReport('order-template.md', template);
      const readers = writeReaders('order-readers', { founder: passLine, cto: passLine, developer: passLine });
      const r = spawnSync(process.execPath, [script, report, '--readers', readers, '--template', tpl], { encoding: 'utf8' });
      expect(r.status).toBe(0);
      expect(r.stdout.trim().split('\n').at(-1)).toBe('readable');
    });

    it('exits 2 when the --template value is missing', { timeout: 20000 }, () => {
      const report = writeReport('missing-value.md', passing);
      const r = spawnSync(process.execPath, [script, report, '--template'], { encoding: 'utf8' });
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('--template <report-template.md>');
    });
  });
});
