import { describe, expect, it } from 'vitest';
import { workIssue } from '../tools/squad/runner-core.mjs';
import { isRefusal, patientGh } from '../tools/squad/runner-gh-patient.mjs';

const WAITS = [5000, 30000, 60000, 120000, 300000, 600000];
const REFUSED = new Error('gh POST repos/o/n/issues/1/comments failed: HTTP 503: unavailable');
const NOT_FOUND = new Error('gh GET repos/o/n/issues/1 failed: HTTP 404');

// A fake gh adapter: each call takes the next outcome of its list (an Error throws, anything else is the result), and an
// exhausted list succeeds. Comments that were posted are kept in order.
function fakeGh(outcomes: Record<string, unknown[]> = {}, fixed: Record<string, Error> = {}) {
  const posted: string[] = [];
  const called: string[] = [];
  const next = (name: string) => {
    called.push(name);
    if (fixed[name]) throw fixed[name];
    const o = outcomes[name]?.shift();
    if (o instanceof Error) throw o;
    return o;
  };
  const gh = {
    queue: () => [],
    issue: () => ({}),
    claim: () => next('claim') ?? true,
    comment: (_n: number, body: string) => { next('comment'); posted.push(body); },
    fail: () => {},
    markFailed: () => { next('markFailed'); },
    draftPr: () => next('draftPr') ?? 'https://pr/1',
    done: () => { next('done'); },
    release: () => { next('release'); },
  };
  return { gh, posted, called };
}

function recorder() {
  const waits: number[] = [];
  const logs: string[] = [];
  return { waits, logs, sleep: async (ms: number) => { waits.push(ms); }, log: (m: string) => { logs.push(m); } };
}

describe('isRefusal', () => {
  it('is true for a rate limit, a gateway error and a dropped connection, whatever the case', () => {
    expect(isRefusal(new Error('You have exceeded a secondary rate limit'))).toBe(true);
    expect(isRefusal(new Error('gh: HTTP 429'))).toBe(true);
    expect(isRefusal(new Error('HTTP 504 Gateway Timeout'))).toBe(true);
    expect(isRefusal(new Error('error connecting to api.github.com'))).toBe(true);
    expect(isRefusal(new Error('Could Not Resolve: DIAL TCP 1.2.3.4'))).toBe(true);
  });

  it('is false for a not found or a validation error', () => {
    expect(isRefusal(NOT_FOUND)).toBe(false);
    expect(isRefusal(new Error('HTTP 422: Validation Failed'))).toBe(false);
  });
});

describe('patientGh comments', () => {
  it('a refused comment does not throw, and is posted before the next one, in order', async () => {
    const { gh, posted } = fakeGh({ comment: [REFUSED] });
    const rec = recorder();
    const patient = patientGh(gh, rec);
    await expect(patient.comment(1, 'first')).resolves.toBeUndefined();
    await patient.comment(1, 'second');
    expect(posted).toEqual(['first', 'second']);
    expect(rec.waits).toEqual([]);
    expect(rec.logs).toHaveLength(1);
  });

  it('a final error drops only that comment', async () => {
    const { gh, posted } = fakeGh({ comment: [NOT_FOUND] });
    const patient = patientGh(gh, recorder());
    await patient.comment(1, 'gone');
    await patient.comment(1, 'kept');
    expect(posted).toEqual(['kept']);
  });

  it('done posts the refused comment before it swaps the labels', async () => {
    const { gh, posted, called } = fakeGh({ comment: [REFUSED] });
    const rec = recorder();
    const patient = patientGh(gh, rec);
    await patient.comment(1, 'announce');
    await patient.done(1);
    expect(posted).toEqual(['announce']);
    expect(called.filter((c) => c === 'done')).toHaveLength(1);
    expect(rec.waits).toEqual([]);
  });
});

describe('patientGh retried calls', () => {
  it('claim succeeds on the third attempt after waits of 5 s and 30 s', async () => {
    const { gh, called } = fakeGh({ claim: [REFUSED, REFUSED] });
    const rec = recorder();
    expect(await patientGh(gh, rec).claim(1)).toBe(true);
    expect(called.filter((c) => c === 'claim')).toHaveLength(3);
    expect(rec.waits).toEqual([5000, 30000]);
  });

  it('a 404 is not retried', async () => {
    const { gh, called } = fakeGh({ claim: [NOT_FOUND] });
    const rec = recorder();
    await expect(patientGh(gh, rec).claim(1)).rejects.toThrow('HTTP 404');
    expect(called.filter((c) => c === 'claim')).toHaveLength(1);
    expect(rec.waits).toEqual([]);
  });

  it('seven refusals in a row throw after the six waits', async () => {
    const { gh, called } = fakeGh({ claim: Array(7).fill(REFUSED) });
    const rec = recorder();
    await expect(patientGh(gh, rec).claim(1)).rejects.toThrow('HTTP 503');
    expect(called.filter((c) => c === 'claim')).toHaveLength(7);
    expect(rec.waits).toEqual(WAITS);
  });
});

describe('patientGh fail', () => {
  it('posts the queued comments, then the reason, then sets the label', async () => {
    const { gh, posted, called } = fakeGh();
    const patient = patientGh(gh, recorder());
    await patient.comment(9, 'earlier');
    await patient.fail(9, 'tests are red');
    expect(posted).toEqual(['earlier', 'Dev Squad stopped: tests are red']);
    expect(called.slice(-1)).toEqual(['markFailed']);
  });

  it('sets the label when the comments stay refused', async () => {
    const { gh, called } = fakeGh({ comment: Array(20).fill(REFUSED) });
    const patient = patientGh(gh, recorder());
    await patient.comment(9, 'stuck');
    await patient.fail(9, 'why');
    expect(called.filter((c) => c === 'markFailed')).toHaveLength(1);
  });
});

describe('patientGh end with refused comments', () => {
  it('done swaps the labels once and does not throw when every comment stays refused', async () => {
    const { gh, called } = fakeGh({ comment: Array(20).fill(REFUSED) });
    const rec = recorder();
    const patient = patientGh(gh, rec);
    await patient.comment(1, 'stuck');
    await expect(patient.done(1)).resolves.toBeUndefined();
    expect(called.filter((c) => c === 'done')).toHaveLength(1);
    expect(rec.waits).toEqual(WAITS);
  });

  it('release swaps the labels once and does not throw when every comment stays refused', async () => {
    const { gh, called } = fakeGh({ comment: Array(20).fill(REFUSED) });
    const patient = patientGh(gh, recorder());
    await patient.comment(1, 'stuck');
    await expect(patient.release(1)).resolves.toBeUndefined();
    expect(called.filter((c) => c === 'release')).toHaveLength(1);
  });
});

describe('isRefusal for a dropped connection', () => {
  it('is true for a reset, a handshake timeout and an unexpected EOF', () => {
    expect(isRefusal(new Error('read tcp 1.2.3.4: connection reset by peer'))).toBe(true);
    expect(isRefusal(new Error('net/http: TLS handshake timeout'))).toBe(true);
    expect(isRefusal(new Error('unexpected EOF'))).toBe(true);
  });
});

describe('workIssue with a refused announcement', () => {
  it('ends as a pull request when the comment that announces a repair is refused once', async () => {
    const red = { ok: false, tail: 'RED after step 01-add-badge: boom', commit: null,
      red: { step: '01-add-badge', failure: 'RED after step 01-add-badge: boom' } };
    const green = { ok: true, tail: '', commit: 'abc123', red: null };
    const steps = [red, green];
    const posted: string[] = [];
    let refuseNext = true;
    const plain = {
      claim: async () => true,
      comment: async (_n: number, body: string) => {
        if (refuseNext && body.startsWith('Step ')) { refuseNext = false; throw REFUSED; }
        posted.push(body);
      },
      fail: async () => {},
      markFailed: async () => {},
      done: async () => {},
      release: async () => {},
      draftPr: async () => 'https://pr/1',
    };
    const plan = { criteria: ['badge shows'], steps: [{ title: 'Add badge', items: ['render it'], files: ['src/badge.ts'] }] };
    const fence = (v: unknown) => '```json\n' + JSON.stringify(v) + '\n```';
    const deps = {
      gh: patientGh(plain, recorder()),
      role: async (name: string) => ({ ok: true, text: name === 'triage'
        ? fence({ route: 'full', areas: ['ui'], questions: [], rationale: 'ok' })
        : name === 'architect' ? fence(plan) : 'PASS' }),
      discard: async () => {},
      worktree: async () => ({ path: '/wt', branch: 'squad/91' }),
      savedRun: () => null,
      saveRun: () => {},
      clearRun: () => {},
      writeTasks: async () => '/wt/tasks',
      steps: async () => steps.shift(),
      leftovers: () => ['src/badge.ts'],
      changed: () => [],
      quality: async () => ({ ok: true, review: { findings: [] }, security: { findings: [] } }),
      push: async () => {},
      decide: async () => {},
      gate: async () => ({ ready: true, text: 'READY: #91' }),
      spent: async () => 0,
      now: () => 0,
    };
    const issue = { number: 91, title: 'Add a badge', body: 'Show a badge on the card.' };
    expect(await workIssue(issue, deps as never, { usdPerIssue: 5, minutes: 30, fixRounds: 1 })).toBe('pr');
    expect(posted.some((b) => b.startsWith('Step 01-add-badge went red'))).toBe(true);
    expect(posted.some((b) => b.startsWith('Draft PR:'))).toBe(true);
  });
});
