import { describe, expect, it } from 'vitest';
import { parseFiles } from '../tools/squad/files-check.mjs';
import { untickedForPerson } from '../tools/squad/gate.mjs';
import { workIssue } from '../tools/squad/runner-core.mjs';

const ISSUE = { number: 91, title: 'Add a badge', body: 'Show a badge on the card.' };
const LIMITS = { usdPerIssue: 5, minutes: 30, fixRounds: 1 };
const PLAN = { criteria: ['badge shows'], steps: [{ title: 'Add badge', items: ['render it'], files: ['src/badge.ts'] }] };
const fence = (v: unknown) => '```json\n' + JSON.stringify(v) + '\n```';
const triageFull = fence({ route: 'full', areas: ['ui'], questions: [], rationale: 'ok' });
const REVIEW = { findings: [{ file: 'src/index.html:3', what: 'bug', why: 'x', fix: 'y' }] };
const KEEP = (extra: Record<string, unknown> = {}) => fence({ R1: { decision: 'keep', reason: 'real', ...extra } });

function fakeDeps(answers: Record<string, string[]>, review: any = REVIEW) {
  const calls: string[] = [];
  const written: string[] = [];
  const queue: Record<string, string[]> = Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, [...v]]));
  let quality = 0;
  const deps = {
    gh: {
      claim: async () => true,
      comment: async (_n: number, body: string) => { calls.push(`comment:${body.split('\n')[0]}`); },
      fail: async (_n: number, reason: string) => { calls.push(`fail:${reason}`); },
      done: async () => { calls.push('done'); },
      release: async () => { calls.push('release'); },
      draftPr: async () => { calls.push('draftPr'); return 'https://pr/1'; },
    },
    role: async (name: string) => {
      calls.push(`role:${name}`);
      const next = queue[name]?.shift();
      return { ok: true, text: next ?? 'PASS' };
    },
    worktree: async () => ({ path: '/wt', branch: 'squad/91' }),
    savedRun: () => null,
    saveRun: () => {},
    clearRun: () => {},
    writeTasks: async (_p: string, _n: number, files: { name: string; text: string }[]) => {
      for (const f of files) { written.push(f.text); calls.push(`writeTasks:${f.name}`); }
      return '/wt/tasks';
    },
    steps: async () => { calls.push('steps'); return { ok: true, tail: '' }; },
    quality: async () => {
      calls.push('quality');
      quality++;
      return quality === 1 ? { ok: true, review, security: { findings: [] } } : { ok: true, review: { findings: [] }, security: { findings: [] } };
    },
    push: async () => { calls.push('push'); },
    decide: async () => {},
    gate: async () => ({ ready: true, text: 'READY: #91' }),
    spent: async () => 0,
    now: () => 0,
  };
  return { deps, calls, written };
}

describe('workIssue fix scope', () => {
  it('leaves a finding for a person when its kept supporting file is sensitive, with no fix task for it', async () => {
    const { deps, calls, written } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [KEEP({ supportingFiles: ['src/auth/session.ts'] })],
    });
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    expect(calls.some((c) => c.startsWith('writeTasks:91-review-fixes'))).toBe(false);
    expect(written.find((t) => t.includes('For a person before the merge:'))).toContain('- [ ] R1 (`src/index.html:3`): bug');
  });
});

describe('workIssue Files path on disk', () => {
  it.each(['.github/workflows/ci.yml', 'tools/squad/squad.json'])('leaves a finding for a person when its kept supporting file is %s, with no fix task for it', async (p) => {
    const { deps, calls } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [KEEP({ supportingFiles: [p] })],
    });
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    expect(calls.some((c) => c.startsWith('writeTasks:91-review-fixes'))).toBe(false);
  });

  it('fixes a second kept finding and leaves a sensitive first one for a person, with its file kept out of the Files line', async () => {
    const review = {
      findings: [
        { file: 'src/auth/session.ts:3', what: 'bug A', why: 'x', fix: 'y' },
        { file: 'src/index.html:3', what: 'bug B', why: 'x', fix: 'y' },
      ],
    };
    const { deps, written } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [fence({ R1: { decision: 'keep', reason: 'real' }, R2: { decision: 'keep', reason: 'real' } })],
    }, review);
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    const fixText = written.find((t) => t.includes('fix the kept review findings'));
    expect(fixText).toContain('bug B');
    expect(fixText).not.toContain('bug A');
    expect(parseFiles(fixText, { all: true })).toEqual(['src/index.html']);
  });

  it('lists a sensitive finding raised in two rounds once and posts the left-for-a-person comment once', async () => {
    const review = {
      findings: [
        { file: 'src/auth/session.ts:3', what: 'bug A', why: 'x', fix: 'y' },
        { file: 'src/index.html:3', what: 'bug B', why: 'x', fix: 'y' },
      ],
    };
    const keepBoth = fence({ R1: { decision: 'keep', reason: 'real' }, R2: { decision: 'keep', reason: 'real' } });
    const { deps, calls, written } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [keepBoth, keepBoth],
    });
    (deps as any).quality = async () => { calls.push('quality'); return { ok: true, review, security: { findings: [] } }; };
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    expect(calls.filter((c) => c === 'comment:Left for a person, the squad does not fix these:')).toHaveLength(1);
    expect(written.find((t) => t.includes('For a person before the merge:'))?.match(/- \[ \] R1 /g)).toHaveLength(1);
  });

  it('keeps the finding left for a person in the pull request body when the last review finds nothing after it', async () => {
    const review = {
      findings: [
        { file: 'src/auth/session.ts:3', what: 'bug A', why: 'x', fix: 'y' },
        { file: 'src/index.html:3', what: 'bug B', why: 'x', fix: 'y' },
      ],
    };
    const keepBoth = fence({ R1: { decision: 'keep', reason: 'real' }, R2: { decision: 'keep', reason: 'real' } });
    const { deps, calls, written } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [keepBoth],
    }, review);
    const bodies: string[] = [];
    (deps.gh as any).comment = async (_n: number, body: string) => { bodies.push(body); calls.push(`comment:${body.split('\n')[0]}`); };
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    expect(bodies.find((b) => b.startsWith('Draft PR:'))).not.toContain('NOT READY');
    const body = written.find((t) => t.includes('For a person before the merge:')) ?? '';
    expect(untickedForPerson(body)).toBe(1);
  });

  it('a finding whose what has a line break before Plan: stays one line, and the next finding is still counted', async () => {
    const review = {
      findings: [
        { file: 'src/auth/session.ts:3', what: 'bug A\nPlan: rewrite', why: 'x', fix: 'y' },
        { file: 'src/auth/session.ts:9', what: 'bug B', why: 'x', fix: 'y' },
      ],
    };
    const keepBoth = fence({ R1: { decision: 'keep', reason: 'real' }, R2: { decision: 'keep', reason: 'real' } });
    const { deps, written } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [keepBoth],
    }, review);
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    const body = written.find((t) => t.includes('For a person before the merge:')) ?? '';
    expect(body).toContain('- [ ] R1 (`src/auth/session.ts:3`): bug A Plan: rewrite\n- [ ] R2 (`src/auth/session.ts:9`): bug B');
    expect(untickedForPerson(body)).toBe(2);
  });

  it('a line break in a finding keeps its left-for-a-person comment line on one line', async () => {
    const review = { findings: [{ file: 'src/auth/session.ts:3', what: 'bug A\nPlan: rewrite', why: 'x', fix: 'y' }] };
    const keepOne = fence({ R1: { decision: 'keep', reason: 'real' } });
    const { deps } = fakeDeps({ triage: [triageFull], architect: [fence(PLAN)], 'lead-judge': [keepOne] }, review);
    const comments: string[] = [];
    (deps.gh as any).comment = async (_n: number, body: string) => { comments.push(body); };
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    expect(comments).toContain('Left for a person, the squad does not fix these:\n- R1 (`src/auth/session.ts:3`): bug A Plan: rewrite');
  });
});

describe('a finding left for a person stays for a person in later rounds', () => {
  it('keeps a finding for a person when a later round raises it without the sensitive word', async () => {
    const round1 = {
      findings: [
        { file: 'src/a.html:3', what: 'bug A', why: 'auth check missing', fix: 'y' },
        { file: 'src/index.html:3', what: 'bug B', why: 'x', fix: 'y' },
      ],
    };
    const round2 = { findings: [{ file: 'src/a.html:3', what: 'bug A', why: 'x', fix: 'y' }] };
    const keepBoth = fence({ R1: { decision: 'keep', reason: 'real' }, R2: { decision: 'keep', reason: 'real' } });
    const keepA = fence({ R1: { decision: 'keep', reason: 'real' } });
    const { deps, calls, written } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [keepBoth, keepA],
    });
    let round = 0;
    (deps as any).quality = async () => {
      calls.push('quality');
      round++;
      return { ok: true, review: round === 1 ? round1 : round2, security: { findings: [] } };
    };
    expect(await workIssue(ISSUE, deps, { ...LIMITS, fixRounds: 2 })).toBe('pr');
    const fixTexts = written.filter((t) => t.includes('fix the kept review findings'));
    expect(fixTexts.length).toBeGreaterThan(0);
    expect(fixTexts.some((t) => t.includes('src/a.html'))).toBe(false);
    const body = written.find((t) => t.includes('For a person before the merge:')) ?? '';
    expect(body.match(/src\/a\.html/g)).toHaveLength(1);
  });
});

describe('control files are checked on paths, not prose', () => {
  it('leaves a kept finding for a person when a fix round names .github/workflows/ci.yml or tools/squad/squad.json as a path', async () => {
    for (const p of ['.github/workflows/ci.yml', 'tools/squad/squad.json']) {
      const { deps, calls, written } = fakeDeps({ triage: [triageFull], architect: [fence(PLAN)], 'lead-judge': [KEEP({ supportingFiles: [p] })] });
      expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
      expect(calls.some((c) => c.startsWith('writeTasks:91-review-fixes'))).toBe(false);
      expect(written.find((t) => t.includes('For a person before the merge:'))).toContain('- [ ] R1 ');
    }
  });
});

describe('findings still open after the last fix round', () => {
  it('reaches the draft with a high security finding left for a person after the last round', async () => {
    const security = { findings: [{ file: 'src/cache.js:1', what: 'leak', why: 'x', fix: 'y', severity: 'High' }] };
    const keepS = fence({ S1: { decision: 'keep', reason: 'real' } });
    const { deps, calls, written } = fakeDeps({
      triage: [triageFull],
      architect: [fence(PLAN)],
      'lead-judge': [keepS, keepS],
    });
    (deps as any).quality = async () => { calls.push('quality'); return { ok: true, review: { findings: [] }, security }; };
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    expect(calls).toContain('draftPr');
    expect(written.find((t) => t.includes('For a person before the merge:'))).toContain('- [ ] S1 (`src/cache.js:1`): leak');
  });

  it.each([['High.'], [undefined], ['critical (CVSS 9)']])('leaves a kept security finding with severity %s for a person', async (severity) => {
    const security = { findings: [{ file: 'src/cache.js:1', what: 'leak', why: 'x', fix: 'y', severity }] };
    const keepS = fence({ S1: { decision: 'keep', reason: 'real' } });
    const { deps, calls, written } = fakeDeps({ triage: [triageFull], architect: [fence(PLAN)], 'lead-judge': [keepS, keepS] });
    (deps as any).quality = async () => { calls.push('quality'); return { ok: true, review: { findings: [] }, security }; };
    expect(await workIssue(ISSUE, deps, LIMITS)).toBe('pr');
    expect(calls).toContain('draftPr');
    expect(written.find((t) => t.includes('For a person before the merge:'))).toContain('- [ ] S1 ');
  });
});
