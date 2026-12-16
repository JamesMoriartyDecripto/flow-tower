/**
 * GET /api/pdf?doc=<tower id | library>&level=1|2|3|4: prints the document view on the server, with the
 * checks `flow-tower export` runs, and answers the PDF as a file. The reader no longer picks "Save as PDF" in a
 * browser, whose print drops the running header and the page numbers.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pdfFileName, workspaceFactsOf, type PrintOutcome, type Printer } from '../cli/printDoc.ts';
import type { Workspace } from '../core/types.ts';
import { crossSite } from './guard.ts';
import { send } from './sharing.ts';

export interface PdfDeps {
  workspace: () => Workspace | undefined;
  /** The origin the document is served from, as the printing browser reaches it. */
  origin: () => string;
  print: Printer;
}

/** One print at a time: a second request while one runs is refused, since each print starts a browser. */
export function pdfHandler({ workspace, origin, print }: PdfDeps): (req: IncomingMessage, res: ServerResponse) => void {
  let printing = false;

  return async (req, res) => {
    if (crossSite(req)) return send(res, 403, { error: 'cross-site requests are refused' });
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(res, 405, { error: 'method not allowed' });
    }
    const params = new URL(req.url ?? '', 'http://local').searchParams;
    const rawLevel = params.get('level') ?? '';
    if (!/^[1-4]$/.test(rawLevel)) return send(res, 400, { error: 'level must be 1, 2, 3 or 4' });
    const level = Number(rawLevel) as 1 | 2 | 3 | 4;
    const doc = params.get('doc') ?? '';
    const ws = workspace();
    const towerId = doc === 'library' ? ws?.projects[0] : doc;
    const known = doc === 'library' ? level === 4 : level < 4 && !!ws?.towers[doc];
    if (!ws || !towerId || !known) return send(res, 404, { error: 'no such tower' });
    if (printing) {
      res.setHeader('Retry-After', '5');
      return send(res, 429, { error: 'a PDF is already being printed; try again in a moment' });
    }

    printing = true;
    let outcome: PrintOutcome;
    try {
      const facts = workspaceFactsOf(ws, towerId, level);
      outcome = await print(`${origin()}/?doc=${encodeURIComponent(doc)}&level=${level}`, facts);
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
    res.setHeader('Content-Disposition', `attachment; filename="${pdfFileName(towerId, level)}"`);
    res.setHeader('Content-Length', outcome.bytes.length);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(outcome.bytes);
  };
}
