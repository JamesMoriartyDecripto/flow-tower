import { DISABLED_MESSAGE, importSqlite } from '../server/history/db.ts';
import { readHermesSession, toMillis, type HermesMessage, type HermesSession } from '../core/hermes-log.ts';
import type { SessionLog } from '../core/session-log.ts';
import type { Subagent } from '../core/session-job.ts';

type SessionRow = HermesSession;

/** The rows a statement returns, typed by the columns this file selects from Hermes. */
const rowsOf = <T>(rows: unknown[]): T[] => rows as T[];

/**
 * Reads one Hermes session and the subagents below it (their children, and theirs in turn) from the Hermes
 * database at `path`. The file is opened read only and closed again. Undefined when the session is not there.
 */
export async function readHermes(path: string, id: string): Promise<{ log: SessionLog; subagents: Subagent[] } | undefined> {
  const sqlite = await importSqlite();
  if (!sqlite) throw new Error(DISABLED_MESSAGE);
  const db = new sqlite.DatabaseSync(path, { readOnly: true });
  try {
    const sessionOf = db.prepare('SELECT * FROM sessions WHERE id = ?');
    const childrenOf = db.prepare('SELECT * FROM sessions WHERE parent_session_id = ? ORDER BY started_at');
    const messagesOf = db.prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY id');
    const main = rowsOf<SessionRow>(sessionOf.all(id))[0];
    if (!main) return undefined;
    const subagents: Subagent[] = [];
    const seen = new Set([id]);
    const queue: SessionRow[] = [main];
    for (let next = queue.shift(); next; next = queue.shift()) {
      for (const child of rowsOf<SessionRow>(childrenOf.all(next.id))) {
        if (seen.has(child.id)) continue;
        seen.add(child.id);
        queue.push(child);
        const log = readHermesSession(child, rowsOf<HermesMessage>(messagesOf.all(child.id)));
        const parent = { id: next.id === id ? 'main' : next.id, at: toMillis(child.started_at) };
        subagents.push({ id: child.id, type: 'subagent', description: child.title ?? undefined, parent, log });
      }
    }
    return { log: readHermesSession(main, rowsOf<HermesMessage>(messagesOf.all(id))), subagents };
  } finally {
    db.close();
  }
}
