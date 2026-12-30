import type { IncomingMessage, ServerResponse } from 'node:http';
import { ANALYSIS_SOURCE, analysisFileName, pdfFileName, towerSource, workspaceFactsOf, type PrintOutcome, type PrintSource, type Printer } from '../cli/printDoc.ts';
import { analysisQuery, parseAnalysisQuery } from '../core/analysis-query.ts';
import type { Workspace } from '../core/types.ts';
import { crossSite } from './guard.ts';
import { send } from './sharing.ts';

export interface PdfDeps {
  workspace: () => Workspace | undefined;
  /** The origin the document is served from, as the printing browser reaches it. */
  origin: () => string;
  print: Printer;
  remote: (req: IncomingMessage) => boolean;
}

interface Job {
  url: string;
  source: PrintSource;
  fileName: string;
}

type Choice = { job: Job } | { refusal: { status: number; body: Record<string, unknown> } };

function choose(params: URLSearchParams, ws: Workspace | undefined, origin: string): Choice {
  if (params.get('analysis') === '1') {
    const view = parseAnalysisQuery(params);
    if (!view) return { refusal: { status: 400, body: { error: 'no such view' } } };
    return { job: { url: `${origin}/?${analysisQuery(view)}`, source: ANALYSIS_SOURCE, fileName: analysisFileName(view) } };
  }
  const rawLevel = params.get('level') ?? '';
  if (!/^[1-4]$/.test(rawLevel)) return { refusal: { status: 400, body: { error: 'level must be 1, 2, 3 or 4' } } };
  const level = Number(rawLevel) as 1 | 2 | 3 | 4;
  const doc = params.get('doc') ?? '';
  const towerId = doc === 'library' ? ws?.projects[0] : doc;
  const known = doc === 'library' ? level === 4 : level < 4 && !!ws && Object.hasOwn(ws.towers, doc);
  if (!ws || !towerId || !known) return { refusal: { status: 404, body: { error: 'no such tower' } } };
  return {
    job: {
      url: `${origin}/?doc=${encodeURIComponent(doc)}&level=${level}`,
      source: towerSource(workspaceFactsOf(ws, towerId, level)),
      fileName: pdfFileName(towerId, level),
    },
  };
}

/** One print at a time: a second request while one runs is refused, since each print starts a browser. */
export function pdfHandler({ workspace, origin, print, remote }: PdfDeps): (req: IncomingMessage, res: ServerResponse) => void {
  let printing = false;

  return async (req, res) => {
    if (crossSite(req)) return send(res, 403, { error: 'cross-site requests are refused' });
    if (remote(req)) return send(res, 403, { error: 'PDF printing is for this machine only', reason: 'remote viewer', fallback: 'print' });
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(res, 405, { error: 'method not allowed' });
    }
    const params = new URL(req.url ?? '', 'http://local').searchParams;
    const choice = choose(params, workspace(), origin());
    if ('refusal' in choice) return send(res, choice.refusal.status, choice.refusal.body);
    const { job } = choice;
    if (printing) {
      res.setHeader('Retry-After', '5');
      return send(res, 429, { error: 'a PDF is already being printed; try again in a moment' });
    }

    printing = true;
    let outcome: PrintOutcome;
    try {
      outcome = await print(job.url, job.source);
    } catch {
      return send(res, 500, { error: 'printing failed' });
    } finally {
      printing = false;
    }

    if (outcome.kind === 'failed') {
      return send(res, 422, { error: 'the document failed its checks', failed: outcome.failed.map(({ name, detail }) => ({ name, detail })) });
    }
    if (outcome.kind === 'no-browser') {
      return send(res, 501, { error: 'this server cannot print PDFs', reason: outcome.reason, fallback: 'print' });
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${job.fileName}"`);
    res.setHeader('Content-Length', outcome.bytes.length);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(outcome.bytes);
  };
}
