import { describe, expect, it } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { identityHandler } from '../src/server/identity';

/**
 * /api/identity (#565): the pid and instance code of this server. A remote viewer must get neither, so the
 * handler is driven with a fake req/res and the socket address decides who is remote.
 */
type Req = { method: string; url: string; headers: Record<string, string>; socket: { remoteAddress: string } };

const local = (headers: Record<string, string> = {}): Req => ({ method: 'GET', url: '/api/identity', headers, socket: { remoteAddress: '127.0.0.1' } });
const remote = (headers: Record<string, string> = {}): Req => ({ ...local(headers), socket: { remoteAddress: '100.64.0.9' } });

function call(handler: ReturnType<typeof identityHandler>, req: Req) {
  const sent = { status: 0, headers: {} as Record<string, string>, body: '' };
  const res = {
    statusCode: 0,
    setHeader(name: string, value: string) { sent.headers[name] = value; },
    end(body?: string) {
      sent.status = res.statusCode;
      sent.body = body ?? '';
    },
  } as unknown as ServerResponse;
  handler(req as unknown as IncomingMessage, res);
  return sent;
}

const hubIdentity = (instance: () => string | undefined = () => 'ab12') =>
  identityHandler({ hub: true, pid: 4242, instance });

describe('identity answers only this machine (#565)', () => {
  it('gives a local request in hub mode its pid and instance code', () => {
    const r = call(hubIdentity(), local());
    expect(r.status).toBe(200);
    expect(JSON.parse(r.body)).toEqual({ pid: 4242, instance: 'ab12' });
  });

  it('reports instance as null when no code is set', () => {
    expect(JSON.parse(call(hubIdentity(() => undefined), local()).body)).toEqual({ pid: 4242, instance: null });
  });

  it('refuses a request from another address without the pid or the code', () => {
    const r = call(hubIdentity(), remote());
    expect(r.status).toBe(403);
    expect(r.body).not.toContain('4242');
    expect(r.body).not.toContain('ab12');
  });

  it('refuses a proxied request from loopback without the pid or the code', () => {
    const r = call(hubIdentity(), local({ 'x-forwarded-for': '100.64.0.9' }));
    expect(r.status).toBe(403);
    expect(r.body).not.toContain('4242');
    expect(r.body).not.toContain('ab12');
  });

  it('refuses a cross-site browser request', () => {
    expect(call(hubIdentity(), local({ 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  });

  it('answers a POST with 405 and Allow: GET', () => {
    const r = call(hubIdentity(), { ...local(), method: 'POST' });
    expect(r.status).toBe(405);
    expect(r.headers.Allow).toBe('GET');
  });
});
