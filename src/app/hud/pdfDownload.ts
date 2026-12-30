export type PdfLevel = 1 | 2 | 3 | 4;

export type PdfJob<T> =
  | { kind: 'idle' }
  | { kind: 'printing'; target: T; startedAt: number }
  | { kind: 'fallback'; target: T; message: string }
  | { kind: 'failed'; target: T; message: string };

/** The query of the document page for a level. Level 4 is the library, whatever doc is passed. */
export function pdfQuery(doc: string, level: PdfLevel, print: boolean): string {
  const q = new URLSearchParams({ doc: level === 4 ? 'library' : doc, level: String(level) });
  if (print) q.set('print', '1');
  return `?${q}`;
}

/** The file name of a Content-Disposition header, kept to safe characters; the fallback when none is left. */
export function fileNameOf(disposition: string | null, fallback: string): string {
  const name = (disposition?.match(/filename="([^"]*)"/)?.[1] ?? '').replace(/[^A-Za-z0-9._-]/g, '');
  return name || fallback;
}

function field(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[key] : undefined;
}

const SAVE_FROM_DIALOG = 'Open the print view and save it from the print dialog.';

/** The job that a non-200 answer of `/api/pdf` leaves in the menu. */
export function jobAfter<T>(target: T, status: number, body: unknown): PdfJob<T> {
  if (status === 403 && field(body, 'fallback') === 'print') {
    return { kind: 'fallback', target, message: `This hub prints PDFs for its own machine only. ${SAVE_FROM_DIALOG}` };
  }
  if (status === 501 || field(body, 'fallback') === 'print') {
    const reason = field(body, 'reason');
    return { kind: 'fallback', target, message: `This server cannot print PDFs (${typeof reason === 'string' ? reason : 'no browser'}). ${SAVE_FROM_DIALOG}` };
  }
  if (status === 422) {
    const failed = field(body, 'failed');
    const names = Array.isArray(failed) ? failed.map((f) => String(field(f, 'name'))) : [];
    return { kind: 'failed', target, message: `The document failed its checks: ${names.join(', ')}.` };
  }
  if (status === 429) return { kind: 'failed', target, message: 'A PDF is already being printed. Try again in a moment.' };
  return { kind: 'fallback', target, message: `The server could not print this PDF. ${SAVE_FROM_DIALOG}` };
}
