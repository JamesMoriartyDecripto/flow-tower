import { describe, expect, it } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pdfFileName, type Printer, type PrintOutcome } from '../src/cli/printDoc';
import { loadLibrary } from '../src/core/loader';
import { pdfHandler } from '../src/server/pdf';

/**
 * GET /api/pdf (#511). A fake req/res drives the handler directly, like tests/hub-views.test.ts does; the
 * printer is a fake that records the url it was asked for, since a real print needs a browser.
 */
type Req = { method: string; url: string; headers: Record<string, string> };

const get = (url: string, headers: Record<string, string> = {}): Req => ({ method: 'GET', url, headers });

/** Run the handler against a fake res; resolves with what it wrote once the response ends. */
function call(handler: (req: IncomingMessage, res: ServerResponse) => void, req: Req): Promise<Sent> {
  const sent: Sent = { status: 0, headers: {}, body: Buffer.alloc(0) };
  return new Promise((done) => {
    const res = {
      statusCode: 0,
      setHeader(name: string, value: string | number) { sent.headers[name] = String(value); },
      end(this: { statusCode: number }, body?: string | Buffer) {
        sent.status = this.statusCode;
        sent.body = Buffer.isBuffer(body) ? body : Buffer.from(body ?? '');
        done(sent);
      },
    } as unknown as ServerResponse;
    handler(req as unknown as IncomingMessage, res);
  });
}

interface Sent { status: number; headers: Record<string, string>; body: Buffer }

const load = async () => (await loadLibrary(['examples/dev-squad'])).workspace;
const TOWER = 'dev-squad.tower.yaml';
const ORIGIN = 'http://127.0.0.1:4321';

/** A printer that records each url and answers with the given outcome. */
function fakePrinter(outcome: PrintOutcome, urls: string[] = []): Printer {
  return async (url) => { urls.push(url); return outcome; };
}

describe('pdf route: refusals (#511)', () => {
  it('refuses a cross-site request with 403 and a non-GET with 405 and Allow', async () => {
    const ws = await load();
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'no-browser', reason: 'x' }), remote: () => false });
    const cross = await call(handler, get(`/?doc=${TOWER}&level=2`, { origin: 'http://evil.example' }));
    expect(cross.status).toBe(403);

    const post = await call(handler, { method: 'POST', url: `/?doc=${TOWER}&level=2`, headers: {} });
    expect(post.status).toBe(405);
    expect(post.headers.Allow).toBe('GET');
  });

  it('answers 400 for a level outside 1 to 4 and 404 for a tower or library that does not fit the level', async () => {
    const ws = await load();
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'no-browser', reason: 'x' }), remote: () => false });
    expect((await call(handler, get(`/?doc=${TOWER}&level=5`))).status).toBe(400);
    expect((await call(handler, get('/?doc=nope.tower.yaml&level=2'))).status).toBe(404);
    expect((await call(handler, get('/?doc=library&level=2'))).status).toBe(404);
  });

  it('answers 404 when no workspace is loaded', async () => {
    const handler = pdfHandler({ workspace: () => undefined, origin: () => ORIGIN, print: fakePrinter({ kind: 'no-browser', reason: 'x' }), remote: () => false });
    expect((await call(handler, get(`/?doc=${TOWER}&level=2`))).status).toBe(404);
  });
});

describe('pdf route: answers (#511)', () => {
  it('answers the printed bytes as a named PDF file, and prints the url of that document', async () => {
    const ws = await load();
    const urls: string[] = [];
    const bytes = Buffer.from('%PDF-1.4 test');
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'ok', bytes }, urls), remote: () => false });
    const res = await call(handler, get(`/?doc=${encodeURIComponent(TOWER)}&level=2`));

    expect(res.status).toBe(200);
    expect(res.headers['Content-Type']).toBe('application/pdf');
    expect(res.headers['Content-Disposition']).toBe('attachment; filename="dev-squad-level2.pdf"');
    expect(res.headers['Content-Length']).toBe(String(bytes.length));
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(res.body.equals(bytes)).toBe(true);
    expect(urls).toEqual([`${ORIGIN}/?doc=${encodeURIComponent(TOWER)}&level=2`]);
  });

  it('answers 422 with the names of the failed checks', async () => {
    const ws = await load();
    const failed = [{ name: 'pages', ok: false, detail: '3 of 4' }];
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'failed', failed }), remote: () => false });
    const res = await call(handler, get(`/?doc=${TOWER}&level=2`));

    expect(res.status).toBe(422);
    expect(JSON.parse(res.body.toString())).toEqual({ error: 'the document failed its checks', failed: [{ name: 'pages', detail: '3 of 4' }] });
  });

  it('answers 501 with the fallback to print when no browser starts', async () => {
    const ws = await load();
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'no-browser', reason: 'install a browser' }), remote: () => false });
    const res = await call(handler, get(`/?doc=${TOWER}&level=2`));

    expect(res.status).toBe(501);
    expect(JSON.parse(res.body.toString())).toMatchObject({ fallback: 'print', reason: 'install a browser' });
  });

  it('answers 500 when the printer throws', async () => {
    const ws = await load();
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: async () => { throw new Error('boom'); }, remote: () => false });
    const res = await call(handler, get(`/?doc=${TOWER}&level=2`));

    expect(res.status).toBe(500);
    expect(JSON.parse(res.body.toString())).toEqual({ error: 'printing failed' });
  });
});

describe('pdf route: one print at a time (#511)', () => {
  it('refuses a second request with 429 while the first print runs, then serves a later one', async () => {
    const ws = await load();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const bytes = Buffer.from('%PDF');
    const print: Printer = async () => { await gate; return { kind: 'ok', bytes }; };
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print, remote: () => false });

    const first = call(handler, get(`/?doc=${TOWER}&level=2`));
    const second = await call(handler, get(`/?doc=${TOWER}&level=2`));
    expect(second.status).toBe(429);
    expect(second.headers['Retry-After']).toBe('5');

    release();
    expect((await first).status).toBe(200);
    expect((await call(handler, get(`/?doc=${TOWER}&level=2`))).status).toBe(200);
  });
});

describe('pdf route: remote viewers (#511)', () => {
  it('answers 403 with the print fallback to a remote viewer, and prints nothing', async () => {
    const ws = await load();
    const urls: string[] = [];
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'ok', bytes: Buffer.from('%PDF') }, urls), remote: () => true });
    const res = await call(handler, get(`/?doc=${TOWER}&level=3`));

    expect(res.status).toBe(403);
    expect(JSON.parse(res.body.toString())).toMatchObject({ fallback: 'print', reason: 'remote viewer' });
    expect(urls).toEqual([]);
  });
});

describe('pdf route: own keys only (#511)', () => {
  it('answers 404 for an inherited property name and prints nothing', async () => {
    const ws = await load();
    const urls: string[] = [];
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'ok', bytes: Buffer.from('%PDF') }, urls), remote: () => false });
    expect((await call(handler, get('/?doc=__proto__&level=2'))).status).toBe(404);
    expect((await call(handler, get('/?doc=constructor&level=2'))).status).toBe(404);
    expect(urls).toEqual([]);
  });
});

describe('pdfFileName (#511)', () => {
  it('names a tower file by its slug and a library by library-level4', () => {
    expect(pdfFileName('a/b/My Tower.tower.yaml', 3)).toBe('my-tower-level3.pdf');
    expect(pdfFileName('x', 4)).toBe('library-level4.pdf');
  });
});

describe('pdf route: Analysis (#574)', () => {
  const analysis = 'analysis=1&source=job-1&project=R%26D%20%232&job=run-9&from=0.25&to=0.75';

  it('prints the url of the view, with a project that holds & and # kept in its parameter', async () => {
    const ws = await load();
    const urls: string[] = [];
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'ok', bytes: Buffer.from('%PDF') }, urls), remote: () => false });
    const res = await call(handler, get(`/?${analysis}`));

    expect(res.status).toBe(200);
    expect(res.headers['Content-Disposition']).toBe('attachment; filename="analysis-r-d-2-run-9.pdf"');
    expect(urls).toEqual([`${ORIGIN}/?analysis=1&source=job-1&project=R%26D+%232&job=run-9&from=0.25&to=0.75`]);
  });

  it('prints the url rebuilt from the parsed view, not the raw query of the request', async () => {
    const ws = await load();
    const urls: string[] = [];
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'ok', bytes: Buffer.from('%PDF') }, urls), remote: () => false });
    await call(handler, get('/?analysis=1&source=job-1&extra=x'));
    expect(urls).toEqual([`${ORIGIN}/?analysis=1&source=job-1`]);
  });

  it('answers 400 for a range that is inverted and prints nothing', async () => {
    const ws = await load();
    const urls: string[] = [];
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'ok', bytes: Buffer.from('%PDF') }, urls), remote: () => false });
    const res = await call(handler, get('/?analysis=1&source=job-1&from=0.8&to=0.2'));

    expect(res.status).toBe(400);
    expect(JSON.parse(res.body.toString())).toEqual({ error: 'no such view' });
    expect(urls).toEqual([]);
  });

  it('answers 403 to a remote viewer and prints nothing', async () => {
    const ws = await load();
    const urls: string[] = [];
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print: fakePrinter({ kind: 'ok', bytes: Buffer.from('%PDF') }, urls), remote: () => true });
    expect((await call(handler, get(`/?${analysis}`))).status).toBe(403);
    expect(urls).toEqual([]);
  });

  it('answers 429 to an Analysis while a tower document prints, and the other way round', async () => {
    const ws = await load();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const print: Printer = async () => { await gate; return { kind: 'ok', bytes: Buffer.from('%PDF') }; };
    const handler = pdfHandler({ workspace: () => ws, origin: () => ORIGIN, print, remote: () => false });

    const tower = call(handler, get(`/?doc=${TOWER}&level=2`));
    expect((await call(handler, get(`/?${analysis}`))).status).toBe(429);
    release();
    expect((await tower).status).toBe(200);

    const job = call(handler, get(`/?${analysis}`));
    expect((await call(handler, get(`/?doc=${TOWER}&level=2`))).status).toBe(429);
    expect((await job).status).toBe(200);
  });
});
