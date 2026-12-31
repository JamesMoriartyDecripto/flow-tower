import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildJob } from '../core/trace-job.ts';
import { stagesOf } from '../core/trace-stage.ts';
import type { ResolvedTower } from '../core/types.ts';
import { isRemote } from './auth.ts';
import { crossSite } from './guard.ts';
import { openTraces, type TraceReader } from './trace-db.ts';

interface Answer {
  status: number;
  type: string;
  body: string;
}

const HASH = /^[0-9a-f]{64}$/i;
const READ_FAILED = { error: 'the records cannot be read' };

const json = (status: number, body: unknown): Answer => ({ status, type: 'application/json', body: JSON.stringify(body) });

function answer(url: URL, reader: TraceReader | undefined, repos: Record<string, string>, towers: ResolvedTower[]): Answer {
  const params = url.searchParams;
  if (url.pathname === '/') return json(200, { jobs: reader?.jobs() ?? [], repos });
  if (url.pathname === '/job') {
    const key = { source: params.get('source') ?? '', project: params.get('project'), job: params.get('job') };
    const { runs, events } = reader?.rows(key) ?? { runs: [], events: [] };
    return runs.length === 0 && events.length === 0 ? json(404, { error: 'no such job' }) : json(200, buildJob(key, runs, events, stagesOf(towers)));
  }
  if (url.pathname === '/text') {
    const hash = params.get('hash') ?? '';
    if (!HASH.test(hash)) return json(400, { error: 'hash must be 64 hex digits' });
    const body = reader?.text(hash);
    return body === undefined ? json(404, { error: 'no such text' }) : { status: 200, type: 'text/plain; charset=utf-8', body };
  }
  return json(404, { error: 'no such route' });
}

function reply(res: ServerResponse, { status, type, body }: Answer): void {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

/**
 * Read-only views of the trace store (#525). The records hold prompts and code, so only this machine
 * may read them. A missing store is an empty list; a store that cannot be read answers 500 with no detail.
 * `repos` maps each tower id to its project folder name, and `towers` gives the loaded towers that a job's
 * phases are read from. Both are read at each request so a reload is seen.
 */
export function tracesHandler(path: string, repos: () => Record<string, string>, towers: () => ResolvedTower[] = () => []): (req: IncomingMessage, res: ServerResponse) => void {
  return async (req, res) => {
    if (crossSite(req)) return reply(res, json(403, { error: 'cross-site requests are refused' }));
    if (isRemote(req, { hub: true })) return reply(res, json(403, { error: 'the traces are for this machine only' }));
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return reply(res, json(405, { error: 'method not allowed' }));
    }
    try {
      const url = new URL(req.url ?? '', 'http://local');
      const reader = await openTraces(path);
      try {
        reply(res, answer(url, reader, repos(), towers()));
      } finally {
        reader?.close();
      }
    } catch {
      reply(res, json(500, READ_FAILED));
    }
  };
}
