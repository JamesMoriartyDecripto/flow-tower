import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { checkGrounded } from '../examples/devops-studio/scripts/check-grounded.mjs';

const script = 'examples/devops-studio/scripts/check-grounded.mjs';
const dir = mkdtempSync(join(tmpdir(), 'quotes-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const root = join(dir, 'api');
const git = (...a: string[]) => execFileSync('git', a, { cwd: root, stdio: 'ignore' });
let facts: { repos: { name: string; root: string; commit: string | null }[] };

beforeAll(() => {
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src/a.js'), 'const first = 1;\nconst ok = await db.ping();\nif (!ok) return res.status(200).json({});\n');
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  facts = { repos: [{ name: 'api', root, commit }] };
});

const Q = 'const ok = await db.ping();';

describe('check-grounded quotes', () => {
  it('verifies a quote on its line', { timeout: 20000 }, () => {
    const r = checkGrounded(`\`api/src/a.js:2\` quote \`${Q}\``, facts);
    expect(r.missing).toEqual([]);
    expect(r.quoted).toBe(1);
  });
  it('rejects the quote on another line', { timeout: 20000 }, () => {
    const r = checkGrounded(`\`api/src/a.js:1\` quote \`${Q}\``, facts);
    expect(r.missing).toEqual([{ cite: 'api/src/a.js:1', reason: 'quote not on the cited lines' }]);
  });
  it('ignores whitespace differences', { timeout: 20000 }, () => {
    const r = checkGrounded('`api/src/a.js:2` quote `const  ok =\tawait db.ping();`', facts);
    expect(r.missing).toEqual([]);
  });
  it('verifies a quote across a range', { timeout: 20000 }, () => {
    const r = checkGrounded('`api/src/a.js:2-3` quote `db.ping(); if (!ok)`', facts);
    expect(r.missing).toEqual([]);
    expect(r.quoted).toBe(1);
  });
  it('rejects a short quote', { timeout: 20000 }, () => {
    const r = checkGrounded('`api/src/a.js:2` quote `ok`', facts);
    expect(r.missing).toEqual([{ cite: 'api/src/a.js:2', reason: 'quote too short' }]);
  });
  it('rejects a quote without a line', { timeout: 20000 }, () => {
    const r = checkGrounded(`\`api/src/a.js\` quote \`${Q}\``, facts);
    expect(r.missing).toEqual([{ cite: 'api/src/a.js', reason: 'quote needs a line' }]);
  });
  it('does not judge the quote span as a citation', { timeout: 20000 }, () => {
    const r = checkGrounded('`api/src/a.js:2` quote `src/missing.js is loaded here`', facts);
    expect(r.missing).toEqual([{ cite: 'api/src/a.js:2', reason: 'quote not on the cited lines' }]);
  });
  it('keeps only the line reason past the end', { timeout: 20000 }, () => {
    const r = checkGrounded(`\`api/src/a.js:9\` quote \`${Q}\``, facts);
    expect(r.missing).toEqual([{ cite: 'api/src/a.js:9', reason: 'line beyond end of file' }]);
  });
  it('requires a verified quote per finding only with the option', { timeout: 20000 }, () => {
    const text = `## Findings\n\n- **DOP01 · x** \`api/src/a.js:2\` quote \`${Q}\`\n- **DOP02 · y** \`api/src/a.js:1\`\n`;
    expect(checkGrounded(text, facts, undefined, undefined, { requireQuotes: true }).uncited).toEqual(['- **DOP02 · y** `api/src/a.js:1`']);
    expect(checkGrounded(text, facts).uncited).toEqual([]);
  });
  it('checks a comma list against the listed lines only', { timeout: 20000 }, () => {
    const ok = checkGrounded('`api/src/a.js:1,3` quote `if (!ok) return res.status(200)`', facts);
    expect(ok.missing).toEqual([]);
    const bad = checkGrounded(`\`api/src/a.js:1,3\` quote \`${Q}\``, facts);
    expect(bad.missing).toEqual([{ cite: 'api/src/a.js:1,3', reason: 'quote not on the cited lines' }]);
  });
  it('CLI --quotes exits 1 without a quote and 0 with one', { timeout: 20000 }, () => {
    const factsFile = join(dir, 'facts.json');
    writeFileSync(factsFile, JSON.stringify(facts));
    const run = (body: string) => {
      const file = join(dir, 'r.md');
      writeFileSync(file, `## Findings\n\n- **DOP01 · x** ${body}\n`);
      return spawnSync('node', [script, file, factsFile, '--quotes'], { encoding: 'utf8' });
    };
    const bad = run('`api/src/a.js:2`');
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain('uncited:');
    const good = run(`\`api/src/a.js:2\` quote \`${Q}\``);
    expect(good.status).toBe(0);
    expect(good.stdout).toContain('quoted: 1');
  });
});
