import { describe, expect, it } from 'vitest';
import type { TraceEvent, TraceFinding, TraceJob, TraceRun, TraceStep } from '../src/core/trace';
import { judge, openItems } from '../src/app/trace/judge';

function ev(id: string, start: number, end: number, over: Partial<TraceEvent> = {}): TraceEvent {
  return { id, phase: 0, who: 'script', kind: 'run', title: `title ${id}`, start, end, failed: false, ...over };
}

function run(over: Partial<TraceRun> = {}): TraceRun {
  return { agent: 'coder', calls: 0, rebuilt: false, inputs: [], steps: [], files: [], findings: [], ...over };
}

function finding(over: Partial<TraceFinding> = {}): TraceFinding {
  return { id: 'f', severity: 'medium', what: 'x', ...over };
}

function job(events: TraceEvent[]): TraceJob {
  return { id: 'j', source: 'test', phases: [{ name: 'work', kind: 'work', events }] };
}

describe('judge', () => {
  it('says yes when a merge is recorded and nothing failed after it', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    expect(judge(job([merge]))).toEqual({ answer: 'yes', line: 'Merged: Merge PR #5.', events: [merge], proof: 'merge' });
  });

  it('says yes after a failed gate when a merge follows it', () => {
    const events = [ev('g', 1, 2, { kind: 'gate', failed: true }), ev('m', 3, 4, { kind: 'merge', title: 'Merge PR #5' })];
    expect(judge(job(events)).answer).toBe('yes');
  });

  it('says not yet when the gate passed and a check that ended after it failed', () => {
    const gate = ev('g', 1, 2, { kind: 'gate' });
    const check = ev('c', 3, 4, { kind: 'check', failed: true });
    expect(judge(job([gate, check]))).toEqual({ answer: 'not yet', line: 'The gate passed, but a later check failed.', events: [gate, check] });
  });

  it('says ready to merge when the gate passed after a check that failed', () => {
    const check = ev('c', 1, 2, { kind: 'check', failed: true });
    const gate = ev('g', 3, 4, { kind: 'gate' });
    expect(judge(job([check, gate])).answer).toBe('yes');
  });

  it('says not yet when a check fails after the merge', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const check = ev('c', 3, 4, { kind: 'check', failed: true });
    expect(judge(job([merge, check]))).toEqual({ answer: 'not yet', line: 'Merged, but a later check failed.', events: [merge, check] });
  });

  it('says not yet when a reviewer asks for changes after the merge', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const review = ev('r', 3, 4, { run: run({ agent: 'reviewer', verdict: 'changes' }) });
    expect(judge(job([merge, review]))).toEqual({
      answer: 'not yet',
      line: 'Merged, but reviewer asked for changes later.',
      events: [merge, review],
    });
  });

  it('says yes after the merge when a reviewer approves later', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const review = ev('r', 3, 4, { run: run({ agent: 'reviewer', verdict: 'approve' }) });
    expect(judge(job([merge, review]))).toEqual({ answer: 'yes', line: 'Merged: Merge PR #5.', events: [merge], proof: 'merge' });
  });

  it('says yes after the merge when only a model run failed later', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const failedRun = ev('r', 3, 4, { run: run({ outcome: 'step-cap' }), failed: true });
    expect(judge(job([merge, failedRun]))).toEqual({ answer: 'yes', line: 'Merged: Merge PR #5.', events: [merge], proof: 'merge' });
  });

  it('says not yet when the gate passed and a reviewer asks for changes later', () => {
    const gate = ev('g', 1, 2, { kind: 'gate' });
    const review = ev('r', 3, 4, { run: run({ agent: 'security', verdict: 'changes' }) });
    expect(judge(job([gate, review]))).toEqual({
      answer: 'not yet',
      line: 'The gate passed, but security asked for changes later.',
      events: [gate, review],
    });
  });

  it('says yes after a passed gate when a reviewer approves later', () => {
    const gate = ev('g', 1, 2, { kind: 'gate' });
    const review = ev('r', 3, 4, { run: run({ verdict: 'approve' }) });
    expect(judge(job([gate, review])).answer).toBe('yes');
  });

  it('says yes after a passed gate when only a model run failed later', () => {
    const gate = ev('g', 1, 2, { kind: 'gate' });
    const failedRun = ev('r', 3, 4, { run: run({ outcome: 'step-cap' }), failed: true });
    expect(judge(job([gate, failedRun])).answer).toBe('yes');
  });

  it('says ready to merge when the last gate passed and no merge is recorded', () => {
    const gate = ev('g', 1, 2, { kind: 'gate' });
    expect(judge(job([gate]))).toEqual({
      answer: 'yes',
      line: 'Ready to merge: every check of the gate passed. No merge is recorded.',
      events: [gate],
      proof: 'gate',
    });
  });

  it('says not yet with the gate note when the last gate failed', () => {
    const gate = ev('g', 1, 2, { kind: 'gate', failed: true, note: 'tests fail' });
    expect(judge(job([gate]))).toEqual({ answer: 'not yet', line: 'The gate said no: tests fail.', events: [gate] });
  });

  it('says not yet without a note when the last gate failed with none', () => {
    expect(judge(job([ev('g', 1, 2, { kind: 'gate', failed: true })])).line).toBe('The gate said no.');
  });

  it('says no when the last check failed', () => {
    expect(judge(job([ev('c', 1, 2, { kind: 'check', failed: true })])).answer).toBe('no');
  });

  it('says not yet when a reviewing agent still asks for changes at the end', () => {
    const events = [
      ev('r1', 1, 2, { run: run({ agent: 'reviewer', verdict: 'changes' }) }),
      ev('r2', 3, 4, { run: run({ agent: 'security', verdict: 'approve' }) }),
    ];
    expect(judge(job(events))).toMatchObject({ answer: 'not yet', line: 'reviewer still asked for changes at the end.' });
  });

  it('uses the last verdict of an agent, not an earlier one', () => {
    const events = [
      ev('r1', 1, 2, { run: run({ agent: 'reviewer', verdict: 'changes' }) }),
      ev('r2', 3, 4, { run: run({ agent: 'reviewer', verdict: 'approve' }) }),
    ];
    expect(judge(job(events)).answer).toBe('yes');
  });

  it('says yes with the check and the reviews when both passed', () => {
    const events = [ev('c', 1, 2, { kind: 'check' }), ev('r', 3, 4, { run: run({ verdict: 'approve' }) })];
    expect(judge(job(events)).line).toBe('The last check passed and the reviews approved.');
  });

  it('says yes with the reviews alone when every last verdict approved', () => {
    expect(judge(job([ev('r', 1, 2, { run: run({ verdict: 'approve' }) })])).line).toBe('The reviews approved.');
  });

  it('says no when the last run did not finish', () => {
    const events = [ev('r', 1, 2, { run: run({ outcome: 'no end recorded' }) })];
    expect(judge(job(events))).toMatchObject({ answer: 'no', line: 'The last run did not finish.' });
  });

  it('names the outcome of a last run that failed', () => {
    const events = [ev('r', 1, 2, { run: run({ outcome: 'crash' }), failed: true })];
    expect(judge(job(events))).toEqual({ answer: 'no', line: 'The last run did not finish: it crashed.', events: [events[0]] });
  });

  it('says its answer was cut at its limit for a truncated last run', () => {
    const events = [ev('r', 1, 2, { run: run({ outcome: 'truncated-answer' }), failed: true })];
    expect(judge(job(events)).line).toBe('The last run did not finish: its answer was cut at its limit.');
  });

  it('says a last run failed without an outcome did not finish, with no words', () => {
    expect(judge(job([ev('r', 1, 2, { run: run(), failed: true })])).line).toBe('The last run did not finish.');
  });

  it('says merged and a later gate passed when a gate passed after the merge', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const gate = ev('g', 3, 4, { kind: 'gate' });
    expect(judge(job([merge, gate]))).toEqual({ answer: 'yes', line: 'Merged, and a later gate passed too.', events: [merge, gate], proof: 'merge' });
  });

  it('says the proof of a yes is the last check when only a check passed', () => {
    expect(judge(job([ev('c', 1, 2, { kind: 'check' })])).proof).toBe('checks');
  });

  it('gives no proof when only the reviews approved', () => {
    expect(judge(job([ev('r', 1, 2, { run: run({ verdict: 'approve' }) })])).proof).toBeUndefined();
  });

  it('gives no proof to a not yet answer', () => {
    expect(judge(job([ev('g', 1, 2, { kind: 'gate', failed: true })])).proof).toBeUndefined();
  });

  it('lists only the reviewers who still ask for changes at the end', () => {
    const asks = ev('r1', 1, 2, { run: run({ agent: 'reviewer', verdict: 'changes' }) });
    const approves = ev('r2', 3, 4, { run: run({ agent: 'security', verdict: 'approve' }) });
    expect(judge(job([asks, approves])).events).toEqual([asks]);
  });

  it('says not recorded for an empty job', () => {
    expect(judge(job([]))).toEqual({ answer: 'not recorded', line: 'The records do not say how it ended.', events: [] });
  });

  it('says not recorded when there are no reviews and no checks', () => {
    expect(judge(job([ev('r', 1, 2, { run: run({ outcome: 'done' }) })])).answer).toBe('not recorded');
  });
});

describe('openItems', () => {
  it('lists postponed objections with their count and the runs that raised them', () => {
    const r = ev('r', 1, 2, { run: run({ findings: [finding({ outcome: 'postponed' }), finding({ outcome: 'postponed' })] }) });
    expect(openItems(job([r]))).toEqual([{ text: '2 objections postponed.', events: [r] }]);
  });

  it('says one postponed objection in the singular', () => {
    const r = ev('r', 1, 2, { run: run({ findings: [finding({ outcome: 'postponed' })] }) });
    expect(openItems(job([r]))).toEqual([{ text: '1 objection postponed.', events: [r] }]);
  });

  it('lists objections with no recorded outcome when some outcome is recorded', () => {
    const r = ev('r', 1, 2, { run: run({ findings: [finding({ outcome: 'fixed' }), finding({})] }) });
    expect(openItems(job([r]))).toEqual([{ text: '1 objection with no recorded outcome.', events: [r] }]);
  });

  it('counts two objections with no recorded outcome in the plural', () => {
    const r = ev('r', 1, 2, { run: run({ findings: [finding({ outcome: 'fixed' }), finding({}), finding({})] }) });
    expect(openItems(job([r]))).toEqual([{ text: '2 objections with no recorded outcome.', events: [r] }]);
  });

  it('says the outcomes were not recorded when no outcome is recorded at all', () => {
    const r = ev('r', 1, 2, { run: run({ findings: [finding({}), finding({})] }) });
    expect(openItems(job([r]))).toEqual([{ text: 'What became of the 2 objections were not recorded.', events: [r] }]);
  });

  it('says what became of one objection in the singular', () => {
    const r = ev('r', 1, 2, { run: run({ findings: [finding({})] }) });
    expect(openItems(job([r]))).toEqual([{ text: 'What became of the 1 objection was not recorded.', events: [r] }]);
  });

  it('lists nothing when the job has no objections', () => {
    expect(openItems(job([ev('r', 1, 2, { run: run() })]))).toEqual([]);
  });
});

describe('judge of a recorded outcome', () => {
  it('says yes with the outcome line and proof outcome when the job delivered', () => {
    const out = ev('o', 1, 2, { kind: 'outcome', title: 'Parser fixed' });
    expect(judge(job([out]))).toEqual({ answer: 'yes', line: 'Parser fixed.', events: [out], proof: 'outcome' });
  });

  it('says no with the line and no proof when the job did not work', () => {
    const out = ev('o', 1, 2, { kind: 'outcome', title: 'Build broke', failed: true });
    const verdict = judge(job([out]));
    expect(verdict).toEqual({ answer: 'no', line: 'Build broke.', events: [out] });
    expect(verdict).not.toHaveProperty('proof');
  });

  it('says not yet when a check failed after a delivered outcome', () => {
    const out = ev('o', 1, 2, { kind: 'outcome', title: 'Parser fixed' });
    const check = ev('c', 3, 4, { kind: 'check', failed: true });
    expect(judge(job([out, check]))).toEqual({ answer: 'not yet', line: 'Recorded as done, but a later check failed.', events: [out, check] });
  });

  it('says not yet when a reviewer asked for changes after a delivered outcome', () => {
    const out = ev('o', 1, 2, { kind: 'outcome', title: 'Parser fixed' });
    const review = ev('r', 3, 4, { run: run({ agent: 'reviewer', verdict: 'changes' }) });
    expect(judge(job([out, review]))).toEqual({
      answer: 'not yet',
      line: 'Recorded as done, but reviewer asked for changes later.',
      events: [out, review],
    });
  });

  it('takes the outcome over an older merge', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const out = ev('o', 3, 4, { kind: 'outcome', title: 'Parser fixed' });
    expect(judge(job([merge, out]))).toEqual({ answer: 'yes', line: 'Parser fixed.', events: [out], proof: 'outcome' });
  });

  it('gives a line that already ends with a full stop only one', () => {
    expect(judge(job([ev('o', 1, 2, { kind: 'outcome', title: 'Parser fixed.' })])).line).toBe('Parser fixed.');
  });

  it('adds no full stop after an outcome that already ends with an exclamation mark', () => {
    expect(judge(job([ev('o', 1, 2, { kind: 'outcome', title: 'Parser fixed!' })])).line).toBe('Parser fixed!');
  });
});

function step(over: Partial<TraceStep> = {}): TraceStep {
  return { kind: 'tool', name: 'write', failed: false, start: 0, end: 0, tone: 'edit', cut: false, ...over };
}

describe('judge of edits after the approval', () => {
  it('says not yet when files changed after a passed gate', () => {
    const gate = ev('g', 1, 2, { kind: 'gate' });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    expect(judge(job([gate, edit]))).toEqual({ answer: 'not yet', line: 'The gate passed, but files changed later.', events: [gate, edit] });
  });

  it('says not yet when files changed after a merge', () => {
    const merge = ev('m', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    expect(judge(job([merge, edit]))).toEqual({ answer: 'not yet', line: 'Merged, but files changed later.', events: [merge, edit] });
  });

  it('says not yet when files changed after a good outcome', () => {
    const out = ev('o', 1, 2, { kind: 'outcome', title: 'Parser fixed' });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    expect(judge(job([out, edit]))).toEqual({ answer: 'not yet', line: 'Recorded as done, but files changed later.', events: [out, edit] });
  });

  it('says not yet when files changed after the last of two approvals with a passed check', () => {
    const check = ev('c', 1, 2, { kind: 'check' });
    const first = ev('r1', 3, 4, { run: run({ agent: 'reviewer', verdict: 'approve' }) });
    const last = ev('r2', 5, 6, { run: run({ agent: 'security', verdict: 'approve' }) });
    const edit = ev('e', 7, 8, { run: run({ steps: [step({ end: 8 })] }) });
    expect(judge(job([check, first, last, edit]))).toEqual({
      answer: 'not yet',
      line: 'The reviews approved, but files changed later.',
      events: [last, edit],
    });
  });

  it('says yes when the edit came before the approval in a run that ended after it', () => {
    const approve = ev('r', 1, 6, { run: run({ verdict: 'approve', steps: [step({ end: 4 })] }) });
    expect(judge(job([approve])).answer).toBe('yes');
  });

  it('says yes when the edit after the approval failed', () => {
    const approve = ev('r', 1, 2, { run: run({ verdict: 'approve' }) });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4, failed: true })] }) });
    expect(judge(job([approve, edit])).answer).toBe('yes');
  });

  it('says yes when only a read came after the approval', () => {
    const approve = ev('r', 1, 2, { run: run({ verdict: 'approve' }) });
    const read = ev('e', 3, 5, { run: run({ steps: [step({ end: 4, tone: 'read' })] }) });
    expect(judge(job([approve, read])).answer).toBe('yes');
  });

  it('says yes when only a commit came after the approval', () => {
    const approve = ev('r', 1, 2, { run: run({ verdict: 'approve' }) });
    const commit = ev('k', 3, 4, { kind: 'commit' });
    expect(judge(job([approve, commit])).answer).toBe('yes');
  });

  it('says yes when the edit came between two approvals', () => {
    const first = ev('r1', 1, 2, { run: run({ agent: 'reviewer', verdict: 'approve' }) });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    const last = ev('r2', 6, 7, { run: run({ agent: 'security', verdict: 'approve' }) });
    expect(judge(job([first, edit, last])).answer).toBe('yes');
  });

  it('says yes when a new gate passed after the edit', () => {
    const edit = ev('e', 1, 4, { run: run({ steps: [step({ end: 3 })] }) });
    const gate = ev('g', 5, 6, { kind: 'gate' });
    expect(judge(job([edit, gate])).answer).toBe('yes');
  });

  it('says yes when a coder run edited only before the approval it ended with', () => {
    const coder = ev('c', 1, 9, { run: run({ steps: [step({ end: 3 })] }) });
    const approve = ev('r', 4, 5, { run: run({ agent: 'reviewer', verdict: 'approve' }) });
    expect(judge(job([coder, approve])).answer).toBe('yes');
  });

  it('says not yet when a coder run edited again after the approval', () => {
    const coder = ev('c', 1, 9, { run: run({ steps: [step({ end: 3 }), step({ end: 7 })] }) });
    const approve = ev('r', 4, 5, { run: run({ agent: 'reviewer', verdict: 'approve' }) });
    expect(judge(job([coder, approve]))).toEqual({
      answer: 'not yet',
      line: 'The reviews approved, but files changed later.',
      events: [approve, coder],
    });
  });

  it('says yes when a coder run edited only before the passed gate it ended with', () => {
    const coder = ev('c', 1, 9, { run: run({ steps: [step({ end: 3 })] }) });
    const gate = ev('g', 4, 5, { kind: 'gate' });
    expect(judge(job([coder, gate])).answer).toBe('yes');
  });

  it('says not yet when a coder run edited again after the passed gate', () => {
    const coder = ev('c', 1, 9, { run: run({ steps: [step({ end: 3 }), step({ end: 7 })] }) });
    const gate = ev('g', 4, 5, { kind: 'gate' });
    expect(judge(job([coder, gate]))).toEqual({
      answer: 'not yet',
      line: 'The gate passed, but files changed later.',
      events: [gate, coder],
    });
  });

  it('keeps the failed check line when a check failed after the gate despite an edit', () => {
    const gate = ev('g', 1, 2, { kind: 'gate' });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    const check = ev('c', 6, 7, { kind: 'check', failed: true });
    expect(judge(job([gate, edit, check]))).toEqual({ answer: 'not yet', line: 'The gate passed, but a later check failed.', events: [gate, check] });
  });

  it('says yes with the merge as proof when a merge, an edit and a second merge came in that order', () => {
    const merge = ev('m1', 1, 2, { kind: 'merge', title: 'Merge PR #5' });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    const again = ev('m2', 6, 7, { kind: 'merge', title: 'Merge PR #6' });
    expect(judge(job([merge, edit, again]))).toMatchObject({ answer: 'yes', proof: 'merge' });
  });

  it('says yes with the merge as proof when an approval, an edit and a merge came in that order', () => {
    const approve = ev('r', 1, 2, { run: run({ verdict: 'approve' }) });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    const merge = ev('m', 6, 7, { kind: 'merge', title: 'Merge PR #5' });
    expect(judge(job([approve, edit, merge]))).toMatchObject({ answer: 'yes', proof: 'merge' });
  });

  it('says yes with the gate as proof when an approval, an edit and a passed gate came in that order', () => {
    const approve = ev('r', 1, 2, { run: run({ verdict: 'approve' }) });
    const edit = ev('e', 3, 5, { run: run({ steps: [step({ end: 4 })] }) });
    const gate = ev('g', 6, 7, { kind: 'gate' });
    expect(judge(job([approve, edit, gate]))).toMatchObject({ answer: 'yes', proof: 'gate' });
  });
});
