import { describe, expect, it } from 'vitest';
import { qualityRounds } from '../tools/squad/runner-quality.mjs';

const fence = (v: unknown) => '```json\n' + JSON.stringify(v) + '\n```';
const finding = (file: string, what: string) => ({ file, what, why: 'it breaks', fix: 'guard it', severity: 'high' });
const issue = { number: 91, title: 'Add a badge', body: 'Show a badge.' };
const keepBoth = { R1: { decision: 'keep', reason: 'a real defect' }, R2: { decision: 'keep', reason: 'a real defect' } };

function fakes(
  reviews: unknown[][],
  runFix: (dir: string, tasks: unknown[]) => Promise<string>,
  guard: () => Promise<void> = async () => {},
) {
  const events: string[] = [];
  const saves: any[] = [];
  const decided: any[] = [];
  const deps = {
    quality: async () => {
      events.push('review');
      return { ok: true, review: { findings: reviews.shift() ?? [] }, security: { findings: [] }, runs: { reviewer: 'run-7' } };
    },
    role: async () => ({ ok: true, text: fence(keepBoth) }),
    writeTasks: async () => { events.push('write'); return '/wt/tasks'; },
    saveRun: async (_n: number, state: unknown) => { saves.push(structuredClone(state)); },
    decide: async (_path: string, _issue: unknown, decisions: any[]) => { decided.push(...decisions); },
  };
  const ctx = {
    deps,
    run: { guard, gh: { comment: async () => {} } },
    path: '/wt',
    issue,
    limits: { fixRounds: 3, rules: 'Rules.' },
    evidence: 'evidence',
    runFix: async (dir: string, tasks: unknown[]) => { events.push('fix'); return runFix(dir, tasks); },
  };
  return { ctx: ctx as never, events, saves, decided };
}

describe('a fix round that stopped before it was recorded', () => {
  it('keeps the round as pending in the saved state when its fix steps fail', async () => {
    const { ctx, saves } = fakes([[finding('src/a.ts', 'first defect')]], async () => { throw new Error('boom'); });
    await expect(qualityRounds(ctx, { fixes: 0, dropped: [], open: [] } as never)).rejects.toThrow('boom');
    const last = saves.at(-1);
    expect(last.fixes).toBe(0);
    expect(last.pendingFix.round).toBe(1);
    expect(last.pendingFix.tasks.map((t: { name: string }) => t.name)).toEqual(['91-review-fixes.md']);
    expect(last.pendingFix.decisions).toEqual([
      expect.objectContaining({ outcome: 'fixed', commit: null, reason: 'a real defect' }),
    ]);
  });

  it('runs the pending fix before any review, records it with the commit, and the next round is 2', async () => {
    const first = fakes([[finding('src/a.ts', 'first defect')]], async () => { throw new Error('boom'); });
    await expect(qualityRounds(first.ctx, { fixes: 0, dropped: [], open: [] } as never)).rejects.toThrow('boom');
    const saved = first.saves.at(-1);

    const second = fakes([[finding('src/b.ts', 'second defect')], []], async () => 'abc123');
    await qualityRounds(second.ctx, saved);

    expect(second.events.slice(0, 3)).toEqual(['write', 'fix', 'review']);
    expect(second.decided[0]).toMatchObject({ outcome: 'fixed', commit: 'abc123' });
    expect(second.events.filter((e) => e === 'write')).toHaveLength(2);
    expect(second.saves.at(-1)).toMatchObject({ fixes: 2, pendingFix: null });
  });

  it('starts with a review when no fix is pending', async () => {
    const { ctx, events } = fakes([[]], async () => 'unused');
    await qualityRounds(ctx, { fixes: 0, dropped: [], open: [] } as never);
    expect(events).toEqual(['review']);
  });

  it('checks the limits before a pending fix runs, and leaves the fix pending when the check fails', async () => {
    const first = fakes([[finding('src/a.ts', 'first defect')]], async () => { throw new Error('boom'); });
    await expect(qualityRounds(first.ctx, { fixes: 0, dropped: [], open: [] } as never)).rejects.toThrow('boom');
    const saved = first.saves.at(-1);

    const second = fakes([[]], async () => 'abc123', async () => { throw new Error('limit reached'); });
    await expect(qualityRounds(second.ctx, saved)).rejects.toThrow('limit reached');

    expect(second.events).toEqual([]);
    expect(second.saves).toEqual([]);
    expect(saved.pendingFix.round).toBe(1);
  });
});
