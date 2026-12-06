import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { checkGrounded } from '../examples/devops-studio/scripts/check-grounded.mjs';

const script = 'examples/devops-studio/scripts/check-grounded.mjs';
const dir = mkdtempSync(join(tmpdir(), 'grounded-'));
const root = join(dir, 'api');
const git = (...a: string[]) => execFileSync('git', a, { cwd: root, stdio: 'ignore' });
let facts: { repos: { name: string; root: string; commit: string | null }[] };

beforeAll(() => {
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src/a.js'), 'a\nb\nc\n');
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  facts = { repos: [{ name: 'api', root, commit }] };
});

const missingOf = (text: string) => checkGrounded(text, facts).missing.map((m) => m.cite);

describe('check-grounded draft rules', () => {
  it('rejects a draft that is a folder', { timeout: 20000 }, () => {
    const drafts = join(dir, 'drafts');
    // The folder must not exist in the repo, or the report is "exists, not new" first.
    mkdirSync(join(drafts, 'api/newdir'), { recursive: true });
    const r = checkGrounded('`api/newdir/ (new)`', facts, undefined, drafts);
    expect(r.missing).toContainEqual({ cite: 'api/newdir/', reason: 'no draft' });
  });
  it('does not ground a finding on a new citation without drafts', { timeout: 20000 }, () => {
    const r = checkGrounded('## Findings\n\n- **DOP01 · x** `api/x.ts (new)`\n', facts);
    expect(r.uncited).toHaveLength(1);
  });
});

describe('check-grounded findings headings and marks', () => {
  it('counts a heading entry with a check id and skips a group heading', { timeout: 20000 }, () => {
    expect(checkGrounded('## Findings\n\n### F1 · DOP24 · x\n- no citation here\n', facts).uncited).toHaveLength(1);
    expect(checkGrounded('## Findings\n\n### CI/CD\n\n- **DOP01 · y** `api/src/a.js:1`\n', facts).uncited).toHaveLength(0);
  });
  it('keeps a label line inside its finding', { timeout: 20000 }, () => {
    expect(checkGrounded('## Findings\n\n### F1 · DOP24 · x\n**Evidence:** see below\n- `api/src/a.js:1`\n', facts).uncited).toHaveLength(0);
  });
  it('rejects a line in a changed mark', { timeout: 20000 }, () => {
    expect(checkGrounded('`api/src/a.js:2 (changed)`', facts).missing).toContainEqual({ cite: 'api/src/a.js:2', reason: 'no line in a (new) or (changed) mark' });
  });
});

describe('check-grounded', () => {
  it('accepts a real line', { timeout: 20000 }, () => {
    const r = checkGrounded('See `api/src/a.js:2`.', facts);
    expect(r.ok).toBe(true);
    expect(r.citations).toEqual(['api/src/a.js:2']);
  });

  it('flags missing line, file, outside path and unknown check', { timeout: 20000 }, () => {
    const text = '`api/src/a.js:9` `api/src/none.js` `api/../../etc/passwd` `DOP99` `npm ci`';
    expect(missingOf(text)).toEqual(['api/src/a.js:9', 'api/src/none.js', 'api/../../etc/passwd', 'DOP99']);
  });

  it('flags a finding without citations', { timeout: 20000 }, () => {
    const r = checkGrounded('## Findings\n\n- **DOP01 · x** nothing\n- **DOP02 · y** `api/src/a.js:1`\n', facts);
    expect(r.uncited).toHaveLength(1);
  });

  it('reads the commit, not the edited working tree', { timeout: 20000 }, () => {
    writeFileSync(join(root, 'src/a.js'), 'x\n'.repeat(20));
    expect(missingOf('`api/src/a.js:9`')).toEqual(['api/src/a.js:9']);
  });

  it('exits 0 when grounded and 1 otherwise', { timeout: 20000 }, () => {
    const f = join(dir, 'facts.json');
    writeFileSync(f, JSON.stringify(facts));
    const good = join(dir, 'good.md');
    const bad = join(dir, 'bad.md');
    writeFileSync(good, '`api/src/a.js:2`');
    writeFileSync(bad, '`api/src/none.js`');
    expect(spawnSync('node', [script, good, f]).status).toBe(0);
    expect(spawnSync('node', [script, bad, f]).status).toBe(1);
  });

  it('treats only bold check ids as entries', { timeout: 20000 }, () => {
    const t = '## Findings\n\n- **DOP01 · x**\n  - **Fix:** do it\n  - `api/src/a.js:1`\n- **DOP02 · y** none\n';
    expect(checkGrounded(t, facts).uncited).toEqual(['- **DOP02 · y** none']);
  });

  it('counts (new) files as proposed, not missing', { timeout: 20000 }, () => {
    const r = checkGrounded('Add `api/src/new.js` (new).', facts);
    expect(r.proposed).toEqual(['api/src/new.js']);
    expect(r.missing).toEqual([]);
  });

  it('resolves @commit citations and flags unknown commits', { timeout: 20000 }, () => {
    const c = facts.repos[0].commit as string;
    expect(missingOf(`\`api/src/a.js:3@${c}\``)).toEqual([]);
    expect(checkGrounded('`api/src/a.js@deadbeef1`', facts).missing[0].reason).toBe('unknown commit');
  });

  it('counts a marker inside the span as proposed', { timeout: 20000 }, () => {
    const r = checkGrounded('Add `api/src/new.js (new)`.', facts);
    expect(r.proposed).toEqual(['api/src/new.js']);
    expect(r.missing).toEqual([]);
  });

  it('flags a new file in an unknown repo', { timeout: 20000 }, () => {
    const r = checkGrounded('Add `web/src/x.js (new)` and `web/y.js` (new).', facts);
    expect(r.missing.map((m) => m.reason)).toEqual(['unknown repo', 'unknown repo']);
    expect(r.proposed).toEqual([]);
  });

  it('flags an existing file marked new', { timeout: 20000 }, () => {
    const r = checkGrounded('Add `api/src/a.js` (new).', facts);
    expect(r.missing).toEqual([{ cite: 'api/src/a.js', reason: 'exists, not new' }]);
  });

  it('rejects several paths in one citation', { timeout: 20000 }, () => {
    const r = checkGrounded('`api/src/{a,b}.js` `api/src/*.js`', facts);
    expect(r.missing.map((m) => m.reason)).toEqual(['one path per citation', 'one path per citation']);
  });

  it('rejects a directory with a line and normalizes ./', { timeout: 20000 }, () => {
    expect(missingOf('`api/src:1`')).toEqual(['api/src:1']);
    expect(missingOf('`api/./src/a.js:2`')).toEqual([]);
  });

  it('rejects line 0 and a reversed range as bad line', { timeout: 20000 }, () => {
    const r = checkGrounded('`api/src/a.js:0` `api/src/a.js:3-2`', facts);
    expect(r.missing.map((m) => m.reason)).toEqual(['bad line', 'bad line']);
  });

  it('takes valid check ids from the checklist without a scorecard', { timeout: 20000 }, () => {
    expect(missingOf('`DOP01` `DOP99`')).toEqual(['DOP99']);
  });

  it('ignores check ids that only appear in scorecard evidence', { timeout: 20000 }, () => {
    const card = { checks: [{ id: 'DOP01', evidence: 'see DOP99' }] };
    expect(checkGrounded('`DOP01` `DOP99`', facts, card).missing.map((m) => m.cite)).toEqual(['DOP99']);
  });

  it('flags a committed symlink cited with a line as missing', { timeout: 20000 }, () => {
    symlinkSync('a.js', join(root, 'src/link.js'));
    git('add', 'src/link.js');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'link');
    const c = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const r = checkGrounded(`\`api/src/link.js:1@${c}\``, facts);
    expect(r.missing.map((m) => m.reason)).toEqual(['symlink']);
  });

  it('resolves a directory with a trailing slash that contains a symlink', { timeout: 20000 }, () => {
    mkdirSync(join(root, 'backup'));
    writeFileSync(join(root, 'backup/f.txt'), 'f\n');
    symlinkSync('f.txt', join(root, 'backup/l'));
    git('add', 'backup');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'backup');
    const c = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    expect(checkGrounded(`\`api/backup/@${c}\``, facts).missing).toEqual([]);
  });

  it('names the repo for an unprefixed path and ignores non-paths', { timeout: 20000 }, () => {
    const r = checkGrounded('`src/a.js:3`', facts);
    expect(r.missing).toEqual([{ cite: 'src/a.js:3', reason: 'missing repo prefix: api/src/a.js' }]);
    expect(missingOf('`npm test` `README`')).toEqual([]);
  });

  it('resolves a directory citation', { timeout: 20000 }, () => {
    expect(missingOf('`api/src/`')).toEqual([]);
    expect(missingOf('`api/nope/`')).toEqual(['api/nope/']);
    expect(checkGrounded('`api/src/:1`', facts).missing[0].reason).toBe('bad line');
  });

  it('requires a draft for a (new) file when drafts is given', { timeout: 20000 }, () => {
    const drafts = mkdtempSync(join(tmpdir(), 'drafts-'));
    mkdirSync(join(drafts, 'api/.github/workflows'), { recursive: true });
    writeFileSync(join(drafts, 'api/.github/workflows/ci.yml'), 'x\n');
    const r = checkGrounded('`api/.github/workflows/ci.yml (new)` `api/deploy.sh (new)`', facts, undefined, drafts);
    expect(r.proposed).toEqual(['api/.github/workflows/ci.yml']);
    expect(r.missing).toEqual([{ cite: 'api/deploy.sh', reason: 'no draft' }]);
  });

  it('rejects a draft citation that climbs out of the drafts folder', { timeout: 20000 }, () => {
    const drafts = mkdtempSync(join(tmpdir(), 'drafts-'));
    const r = checkGrounded('`api/../../etc/passwd (new)`', facts, undefined, drafts);
    expect(r.proposed).toEqual([]);
    expect(r.missing).toHaveLength(1);
  });

  it('checks a finding that opens with a bold new', { timeout: 20000 }, () => {
    const r = checkGrounded('## Findings\n\n- **new · something** bad, see `repo/missing.md:3`\n', facts);
    expect(r.ok).toBe(false);
    expect(r.uncited).toEqual(['- **new · something** bad, see `repo/missing.md:3`']);
  });

  it('resolves a (changed) citation against the commit and the draft', { timeout: 20000 }, () => {
    const drafts = mkdtempSync(join(tmpdir(), 'drafts-'));
    mkdirSync(join(drafts, 'api/src'), { recursive: true });
    writeFileSync(join(drafts, 'api/src/a.js'), 'y\n');
    expect(checkGrounded('`api/src/a.js (changed)`', facts, undefined, drafts).missing).toEqual([]);
    const none = mkdtempSync(join(tmpdir(), 'drafts-'));
    expect(checkGrounded('`api/src/a.js (changed)`', facts, undefined, none).missing).toEqual([{ cite: 'api/src/a.js', reason: 'no draft' }]);
  });

  it('ignores the Dropped section', { timeout: 20000 }, () => {
    expect(missingOf('## Dropped\n\n- `api/src/none.js`\n\n## Next\n')).toEqual([]);
  });

  it('ignores a level-3 Dropped section in the appendix', { timeout: 20000 }, () => {
    expect(missingOf('## Appendix\n\n### Dropped\n\n- `api/src/none.js`\n\n### Next\n')).toEqual([]);
  });

  it('counts a drafted new file as a citation and hints a draft behind a bare name', { timeout: 20000 }, () => {
    const drafts = mkdtempSync(join(tmpdir(), 'drafts-'));
    mkdirSync(join(drafts, 'api'), { recursive: true });
    writeFileSync(join(drafts, 'api/livez.ts'), 'x\n');
    const r = checkGrounded('## Findings\n\n- **DOP01 · x** see `api/livez.ts (new)`\n', facts, undefined, drafts);
    expect(r.uncited).toEqual([]);
    const hint = checkGrounded('`livez.ts`', facts, undefined, drafts);
    expect(hint.missing).toEqual([{ cite: 'livez.ts', reason: 'missing repo prefix: api/livez.ts (new)' }]);
  });
  it('flags an unprefixed span with a line that resolves in no repo or in several', { timeout: 20000 }, () => {
    const none = checkGrounded('## Findings\n\n- **DOP01 · x** see `nope/src/x.js:3`\n', facts);
    expect(none.missing).toContainEqual({ cite: 'nope/src/x.js:3', reason: 'no repo has this file' });
    const mk = (n: string) => {
      const r = mkdtempSync(join(tmpdir(), `grounded-${n}-`));
      mkdirSync(join(r, 'src'));
      writeFileSync(join(r, 'src/a.js'), 'a\n');
      return { name: n, root: r, commit: null };
    };
    const two = checkGrounded('`src/a.js:1`', { repos: [mk('r1'), mk('r2')] });
    expect(two.missing[0].reason).toContain('in several repos');
  });
  it('checks an entry with no bullet and no check id', { timeout: 20000 }, () => {
    expect(checkGrounded('## Findings\n\n**Missing MFA** · must · S · security\n- no citation\n', facts).uncited).toHaveLength(1);
  });
  it('flags a wrong repo prefix on a real path and ignores a generic path', { timeout: 20000 }, () => {
    const r = checkGrounded('## Findings\n\n- **DOP01 · x** `wrong/src/a.js` `docs/nothing.md`\n', facts);
    expect(r.missing).toHaveLength(1);
    expect(r.missing[0].cite).toBe('wrong/src/a.js');
    expect(r.missing[0].reason).toContain('unknown repo prefix');
  });
});
