import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Request guards shared by the endpoints that accept writes. The server binds to 127.0.0.1, but any
 * web page the user visits can still send requests to it: these checks make sure only this app, or
 * a local tool that is not a browser (curl, hooks, OTLP exporters), gets through.
 */

/**
 * Exact MIME essence. A substring test is not enough: `text/plain;x=application/json` contains it,
 * yet browsers send it cross-site without a CORS preflight because its essence is text/plain.
 */
export const isJson = (req: IncomingMessage) =>
  (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase() === 'application/json';

/**
 * A browser request from another site. Browsers say so with Sec-Fetch-Site or an Origin that is not
 * this server; tools that are not browsers send neither, so they still pass.
 */
export function crossSite(req: IncomingMessage): boolean {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host !== req.headers.host;
  } catch {
    return true;
  }
}

/** The routes that check cross-site requests themselves (/api/..., /v1/...). */
const SELF_CHECKED = /^\/(api|v1)(\/|$)/;
/** The app page a browser opens by typing or following a link: a navigation, not a script or a module. */
const APP_PAGE = /^\/(index\.html)?$/;

const refuseCrossSite = (res: ServerResponse) => {
  res.statusCode = 403;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error: 'cross-site requests are refused' }));
};

/**
 * Connect middleware for what Vite serves (modules, /@fs, files): a page of another site may load the app
 * page itself, but not the server's modules or files. The API routes check cross-site on their own.
 */
export function siteGuard() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!crossSite(req)) return next();
    let path: string;
    try {
      path = new URL(req.url ?? '/', 'http://local').pathname;
    } catch {
      return refuseCrossSite(res);
    }
    if (SELF_CHECKED.test(path)) return next();
    const navigation = (req.method === 'GET' || req.method === 'HEAD') && req.headers['sec-fetch-mode'] === 'navigate';
    if (navigation && APP_PAGE.test(path)) return next();
    refuseCrossSite(res);
  };
}
