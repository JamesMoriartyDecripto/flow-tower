import type { IncomingMessage, ServerResponse } from 'node:http';
import { crossSite } from './guard.ts';
import { isRemote } from './auth.ts';
import { send } from './sharing.ts';

/**
 * Who answers on this port: the pid and the instance code. `stop` relies on the code, so a remote viewer
 * gets a refusal with neither value. `instance` is read per request because the code is set after start.
 */
export function identityHandler({ hub, pid, instance }: { hub: boolean; pid: number; instance: () => string | undefined }): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (crossSite(req)) return send(res, 403, { error: 'cross-site requests are refused' });
    if (isRemote(req, { hub })) return send(res, 403, { error: 'identity is for this machine only' });
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(res, 405, { error: 'method not allowed' });
    }
    send(res, 200, { pid, instance: instance() ?? null });
  };
}
