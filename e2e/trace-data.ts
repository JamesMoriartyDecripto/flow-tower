import type { BrowserContext, Page } from '@playwright/test';
import { buildJob } from '../src/core/trace-job.ts';
import type { TraceEventRow, TraceJob, TraceRunRow, TraceText } from '../src/core/trace.ts';
import type { TraceJobSummary } from '../src/server/trace-db.ts';

const KEY = { source: 'squad', project: 'demo-shop', job: '42' };
const T0 = Date.UTC(2026, 0, 12, 9, 0, 0);
const MIN = 60_000;
const HASH = (n: number) => n.toString(16).padStart(64, '0');
const PROMPT = 'Add a cart total that rounds each line to cents before summing.';
const SECOND_PROMPT = 'Fix the cart test that times out on an empty basket.';
export const BODIES = new Map([
  [HASH(1), PROMPT],
  [HASH(3), SECOND_PROMPT],
  [HASH(5), JSON.stringify({ path: 'src/cart.ts', content: 'export const total = 1;\nexport const tax = 2;\n' })],
  [HASH(6), 'Edited src/cart.ts\n  1 line changed'],
  [HASH(7), JSON.stringify({ path: 'src/basket.ts' })],
  [HASH(8), 'export const basket = [];\n  // indented line'],
]);

function run(id: string, agent: string, startMin: number, endMin: number, extra: Partial<TraceRunRow> = {}): TraceRunRow {
  return {
    id,
    source: KEY.source,
    tower: null,
    project: KEY.project,
    job: KEY.job,
    phase: null,
    agent,
    model: 'model-a',
    node: null,
    commitSha: null,
    parentId: null,
    configHash: null,
    started: T0 + startMin * MIN,
    ended: T0 + endMin * MIN,
    outcome: 'finish',
    mode: null,
    cost: 0.42,
    promptTokens: 12_000,
    cachedTokens: 9_000,
    outputTokens: 800,
    ...extra,
  };
}

function row(id: string, kind: string, atMin: number, extra: Partial<TraceEventRow> = {}): TraceEventRow {
  const at = T0 + atMin * MIN;
  return {
    id,
    source: KEY.source,
    tower: null,
    runId: null,
    project: KEY.project,
    job: KEY.job,
    phase: null,
    kind,
    name: null,
    started: at,
    ended: at,
    status: null,
    data: {},
    input: null,
    output: null,
    ...extra,
  };
}

function text(n: number): TraceText {
  return { hash: HASH(n), size: 120 };
}

function nodeOf(agent: string | null, node: string | undefined): string | null {
  if (agent === 'developer') return node ?? null;
  return agent === 'architect' ? 'plan.architect' : null;
}

/** One invented job: a plan, a build with two coder runs (the second did not finish), a review with two findings, a fix. */
export function demoJob(tower = 'Team Hub', node?: string): TraceJob {
  const runs = [
    run('run-plan', 'architect', 0, 3),
    run('run-build-1', 'developer', 4, 12),
    run('run-build-2', 'developer', 13, 18, { outcome: 'timeout' }),
    run('run-review', 'reviewer', 19, 24),
    run('run-fix', 'developer', 25, 30),
  ].map((r) => ({ ...r, tower, node: nodeOf(r.agent, node) }));
  const events = [
    row('ev-issue', 'issue', 0, { name: 'cart', data: { title: 'Cart totals' } }),
    row('ev-in-1', 'input', 4, { runId: 'run-build-1', name: 'prompt', input: text(1) }),
    row('ev-call-1', 'call', 5, {
      runId: 'run-build-1',
      name: 'edit_file',
      ended: T0 + 6 * MIN,
      data: { target: 'src/cart.ts', promptTokens: 4_000, cachedTokens: 3_000, outputTokens: 300, finishReason: 'stop' },
      output: text(2),
    }),
    row('ev-tool-1', 'tool', 6, { runId: 'run-build-1', name: 'edit_file', data: { target: 'src/cart.ts' }, input: text(5), output: text(6) }),
    row('ev-tool-2', 'tool', 8, { runId: 'run-build-1', name: 'read_file', data: { target: 'src/basket.ts' }, input: text(7), output: text(8) }),
    row('ev-call-2', 'call', 7, {
      runId: 'run-build-1',
      name: 'read_file',
      ended: T0 + 8 * MIN,
      data: { promptTokens: 6_000, cachedTokens: 5_000, outputTokens: 120, finishReason: 'stop' },
    }),
    row('ev-call-3', 'call', 9, {
      runId: 'run-build-1',
      name: 'run',
      ended: T0 + 10 * MIN,
      data: { promptTokens: 7_000, cachedTokens: 6_000, outputTokens: 200, finishReason: 'stop' },
    }),
    row('ev-call-4', 'call', 10, {
      runId: 'run-build-1',
      name: 'edit_file',
      ended: T0 + 11 * MIN,
      data: { promptTokens: 8_000, cachedTokens: 7_000, outputTokens: 250, finishReason: 'stop' },
    }),
    row('ev-in-2', 'input', 13, { runId: 'run-build-2', name: 'prompt', input: text(3) }),
    row('ev-review-1', 'report', 24, { runId: 'run-review', data: { verdict: 'changes' }, output: text(4) }),
    row('ev-call-5', 'call', 20, {
      runId: 'run-review',
      name: 'read_file',
      ended: T0 + 21 * MIN,
      data: { promptTokens: 9_000, cachedTokens: 4_000, outputTokens: 1_200, finishReason: 'length' },
    }),
    row('ev-call-6', 'call', 22, {
      runId: 'run-review',
      name: 'read_file',
      ended: T0 + 23 * MIN,
      data: { promptTokens: 9_500, cachedTokens: 8_000, outputTokens: 400, finishReason: 'stop' },
    }),
    row('ev-find-1', 'finding', 23, {
      runId: 'run-review',
      name: 'src/cart.ts',
      data: { severity: 'high', what: 'Totals are summed before rounding.' },
    }),
    row('ev-find-2', 'finding', 23, {
      runId: 'run-review',
      name: 'src/cart.ts',
      data: { severity: 'low', what: 'The helper name is unclear.' },
    }),
    row('ev-decide-1', 'decision', 29, { name: 'ev-find-1', status: 'fixed', data: { reason: 'Rounded per line.', commit: 'a1b2c3d' } }),
    row('ev-commit', 'commit', 30, { name: 'fix: round cart lines', data: { commit: 'a1b2c3d' } }),
  ].map((e) => ({ ...e, tower }));
  return buildJob(KEY, runs, events, (_tower, nodeName) => (nodeName === 'plan.architect' ? 'plan' : undefined));
}

/**
 * The job list and the job's text bodies, answered by route: on a context, for every page of it (a print tab too).
 * With `jobs: 0` the list is empty. The job is recorded under `tower`; `repos` maps a tower id to the folder it runs in.
 */
export async function mockTraces(
  target: Page | BrowserContext,
  { jobs, tower = 'Team Hub', repos = {}, node }: { jobs: number; tower?: string; repos?: Record<string, string>; node?: string },
): Promise<void> {
  const job = demoJob(tower, node);
  const summary: TraceJobSummary = {
    source: KEY.source,
    tower,
    project: KEY.project,
    job: KEY.job,
    start: T0,
    end: T0 + 30 * MIN,
    runs: 5,
    cost: 2.1,
    failed: 1,
  };
  const list = Array.from({ length: jobs }, () => summary);
  const at = (path: string) => (url: URL) => url.pathname === path;
  await target.route(at('/api/traces'), (route) => route.fulfill({ json: { jobs: list, repos } }));
  await target.route(at('/api/traces/job'), (route) => route.fulfill({ json: job }));
  await target.route(at('/api/traces/text'), (route) => {
    const hash = new URL(route.request().url()).searchParams.get('hash') ?? '';
    return route.fulfill({ contentType: 'text/plain; charset=utf-8', body: BODIES.get(hash) ?? '' });
  });
}
