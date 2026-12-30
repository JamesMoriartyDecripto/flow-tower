import { describe, expect, it } from 'vitest';
import { qualityRounds } from '../tools/squad/runner-quality.mjs';

const fence = (v: unknown) => '```json\n' + JSON.stringify(v) + '\n```';
const finding = (file: string, what: string) => ({ file, what, why: 'it breaks', fix: 'guard it', severity: 'high' });
const issue = { number: 91, title: 'Add a badge', body: 'Show a badge.' };
const KEEP = fence({ R1: { decision: 'keep', reason: 'a real defect' } });
const OPEN = fence({ R1: { decision: 'open', reason: 'needs the cache', read: ['src/c.ts'] } });
const OPEN_AGAIN = fence({ R1: { decision: 'open', reason: 'still unsure', read: ['src/d.ts'] } });

// Fakes for qualityRounds: `answers` gives each lead-judge request its answer in order, and every request is recorded
// with the files and the last line it was given.
function fakes(answers: string[]) {
  const asks: { prompt: string; files: string[]; last: string }[] = [];
  const queue = [...answers];
  let reviews = 0;
  const deps = {
    // The finding is raised on the first review only; after its fix round the next review finds nothing.
    quality: async () => {
      reviews++;
      const findings = reviews === 1 ? [finding('src/a.ts', 'first defect')] : [];
      return { ok: true, review: { findings }, security: { findings: [] }, runs: {} };
    },
    role: async (_name: string, prompt: string, _path: string, _n: number, pack: { files: string[]; last: string }) => {
      asks.push({ prompt, files: pack.files, last: pack.last });
      return { ok: true, text: queue.shift() ?? '' };
    },
    writeTasks: async () => '/wt/tasks',
    saveRun: async () => {},
    decide: async () => {},
  };
  const ctx = {
    deps,
    run: { guard: async () => {}, gh: { comment: async () => {} } },
    path: '/wt',
    issue,
    limits: { fixRounds: 3, rules: 'Rules.' },
    evidence: 'evidence',
    runFix: async () => 'abc123',
  };
  const state = { fixes: 0, dropped: [], open: [], pendingFix: null };
  return { ctx: ctx as never, asks, state };
}

describe('the judge leaves a finding open and asks for the files it names', () => {
  it('asks once, with the finding files, when no finding is open', async () => {
    const { ctx, asks, state } = fakes([KEEP]);
    await qualityRounds(ctx, state);
    expect(asks).toHaveLength(1);
    expect(asks[0].files).toEqual(['src/a.ts']);
    expect(asks[0].last).toBe('');
  });

  it('asks again with the same prompt, the named file last, and the open id in last, and uses that answer', async () => {
    const { ctx, asks, state } = fakes([OPEN, KEEP]);
    await qualityRounds(ctx, state);
    expect(asks).toHaveLength(2);
    expect(asks[1].prompt).toBe(asks[0].prompt);
    expect(asks[1].files).toEqual(['src/a.ts', 'src/c.ts']);
    expect(asks[1].last).toBe('You left these open: R1. The files you asked for are now shown after the others. Answer again with the json block for every id, with keep or drop only.');
    expect(state.fixes).toBe(1);
  });

  it('allows an open answer in the retry after a refused first answer, and reads the named file then', async () => {
    const { ctx, asks, state } = fakes(['not json', OPEN, KEEP]);
    await qualityRounds(ctx, state);
    expect(asks).toHaveLength(3);
    expect(asks[1].files).toEqual(['src/a.ts']);
    expect(asks[1].last.startsWith('Your last answer was refused: ')).toBe(true);
    expect(asks[2].files).toEqual(['src/a.ts', 'src/c.ts']);
    expect(asks[2].last).toContain('R1');
    expect(state.fixes).toBe(1);
  });

  it('refuses an answer that is still open, asks once more, then stops when that one is bad too', async () => {
    const { ctx, asks, state } = fakes([OPEN, OPEN_AGAIN, OPEN_AGAIN]);
    await expect(qualityRounds(ctx, state)).rejects.toThrow('lead-judge gave no usable answer');
    expect(asks).toHaveLength(3);
    expect(asks[2].last).toContain('Your last answer was refused: R1: decision must be keep or drop.');
    expect(asks[2].last.startsWith('You left these open: R1.')).toBe(true);
  });
});
