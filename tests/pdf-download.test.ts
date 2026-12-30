import { describe, expect, it } from 'vitest';
import { fileNameOf, jobAfter, pdfQuery } from '../src/app/hud/pdfDownload.ts';

describe('pdfQuery', () => {
  it('keeps the document of levels 1 to 3 and asks for the print view only when told', () => {
    expect(pdfQuery('dev-squad', 2, false)).toBe('?doc=dev-squad&level=2');
    expect(pdfQuery('dev-squad', 3, true)).toBe('?doc=dev-squad&level=3&print=1');
  });

  it('opens the library at level 4, whatever document is passed', () => {
    expect(pdfQuery('dev-squad', 4, false)).toBe('?doc=library&level=4');
  });
});

describe('fileNameOf', () => {
  it('reads a normal attachment name', () => {
    expect(fileNameOf('attachment; filename="dev-squad-level2.pdf"', '2.pdf')).toBe('dev-squad-level2.pdf');
  });

  it('strips slashes, spaces and brackets from a name', () => {
    expect(fileNameOf('attachment; filename="../etc/x.pdf"', '2.pdf')).toBe('..etcx.pdf');
    expect(fileNameOf('attachment; filename="report (1).pdf"', '2.pdf')).toBe('report1.pdf');
  });

  it('gives the fallback when the header is missing or has no name', () => {
    expect(fileNameOf(null, '2.pdf')).toBe('2.pdf');
    expect(fileNameOf('attachment', '2.pdf')).toBe('2.pdf');
  });
});

describe('jobAfter', () => {
  it('names the reason of a 501 that has no browser', () => {
    expect(jobAfter(2, 501, { error: 'this server cannot print PDFs', reason: 'no browser', fallback: 'print' })).toEqual({
      kind: 'fallback',
      target: 2,
      message: 'This server cannot print PDFs (no browser). Open the print view and save it from the print dialog.',
    });
  });

  it('falls back to the print view on a 503 that carries fallback print', () => {
    expect(jobAfter(1, 503, { reason: 'chromium crashed', fallback: 'print' })).toEqual({
      kind: 'fallback',
      target: 1,
      message: 'This server cannot print PDFs (chromium crashed). Open the print view and save it from the print dialog.',
    });
  });

  it('lists the names of the checks that failed on a 422', () => {
    const body = { error: 'the document failed its checks', failed: [{ name: 'links', detail: 'a' }, { name: 'pages', detail: 'b' }] };
    expect(jobAfter(3, 422, body)).toEqual({ kind: 'failed', target: 3, message: 'The document failed its checks: links, pages.' });
  });

  it('asks the reader to try again on a 429', () => {
    expect(jobAfter(2, 429, { error: 'busy' })).toEqual({
      kind: 'failed',
      target: 2,
      message: 'A PDF is already being printed. Try again in a moment.',
    });
  });

  it('falls back to the print view when the route is missing (404) or the network failed (0)', () => {
    const message = 'The server could not print this PDF. Open the print view and save it from the print dialog.';
    expect(jobAfter(2, 404, undefined)).toEqual({ kind: 'fallback', target: 2, message });
    expect(jobAfter(2, 0, undefined)).toEqual({ kind: 'fallback', target: 2, message });
  });

  it('says the hub prints for its own machine only when a remote viewer gets a 403', () => {
    expect(jobAfter(3, 403, { error: 'PDF printing is for this machine only', reason: 'remote viewer', fallback: 'print' })).toEqual({
      kind: 'fallback',
      target: 3,
      message: 'This hub prints PDFs for its own machine only. Open the print view and save it from the print dialog.',
    });
  });
});
