// Local, optional record of what each squad job did. It holds prompts and tool results, so it is private,
// redacted before it is written, and pruned by age.
import { chmodSync, existsSync, mkdirSync, closeSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { redact, redactAll } from './redact.mjs';

/** How long texts and rows are kept, in days, counted from `now` at open. */
export const KEEP = { textDays: 14, rowDays: 395 };
const DAY = 86_400_000;
const SCHEMA_VERSION = 1;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS texts (hash TEXT PRIMARY KEY, body TEXT NOT NULL, seen INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, project TEXT, issue TEXT, step TEXT, role TEXT, model TEXT, node TEXT, commit_sha TEXT,
    started INTEGER NOT NULL, ended INTEGER, outcome TEXT, mode TEXT, cost REAL, prompt_tokens INTEGER, cached_tokens INTEGER, output_tokens INTEGER)`,
  `CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, run_id TEXT, project TEXT, issue TEXT, step TEXT, kind TEXT NOT NULL, name TEXT,
    started INTEGER NOT NULL, ended INTEGER NOT NULL, status TEXT, data TEXT, input TEXT, output TEXT)`,
  `CREATE INDEX IF NOT EXISTS runs_by_issue ON runs(project, issue, started)`,
  `CREATE INDEX IF NOT EXISTS events_by_issue ON events(project, issue, started)`,
  `CREATE INDEX IF NOT EXISTS events_by_started ON events(started)`,
  `CREATE INDEX IF NOT EXISTS texts_by_seen ON texts(seen)`,
];

/** Owner only, best effort: a file system that refuses chmod is not an error. */
function ownerOnly(path, mode) {
  try { chmodSync(path, mode); } catch { /* best effort */ }
}

/** Creates the file empty with 0600 when it is missing, and tightens it when it exists. */
function prepareFile(path) {
  closeSync(openSync(path, 'a', 0o600));
  ownerOnly(path, 0o600);
}

/** Loads node:sqlite, hiding only SQLite's ExperimentalWarning while the module loads. Rejects when unavailable. */
async function loadSqlite() {
  const emitWarning = process.emitWarning;
  process.emitWarning = function (warning, type, ...rest) {
    const kind = typeof type === 'object' && type !== null ? type.type : type;
    const message = warning instanceof Error ? warning.message : warning;
    if (kind === 'ExperimentalWarning' && typeof message === 'string' && message.includes('SQLite')) return;
    return emitWarning.call(this, warning, type, ...rest);
  };
  try {
    return await import('node:sqlite');
  } finally {
    process.emitWarning = emitWarning;
  }
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const issueText = (issue) => (issue === undefined || issue === null ? null : String(issue));

/**
 * Opens (creating if needed) the trace store at `path` and returns it. Refuses a file with a newer schema.
 * Prunes rows and texts past KEEP relative to `now`.
 */
export async function openStore(path, now = Date.now()) {
  const { DatabaseSync } = await loadSqlite();
  const dir = dirname(path);
  if (!existsSync(dir)) { mkdirSync(dir, { recursive: true, mode: 0o700 }); ownerOnly(dir, 0o700); }
  prepareFile(path);
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout = 250');
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA synchronous = NORMAL');
    db.exec('PRAGMA secure_delete = ON');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > SCHEMA_VERSION) {
      throw new Error(`trace store ${path} has schema version ${version}, newer than ${SCHEMA_VERSION}; refusing to open it`);
    }
    for (const sql of SCHEMA) db.exec(sql);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    for (const suffix of ['-wal', '-shm']) if (existsSync(`${path}${suffix}`)) ownerOnly(`${path}${suffix}`, 0o600);
    prune(db, now);
    return storeOf(db);
  } catch (err) {
    db.close();
    throw err;
  }
}

function prune(db, now) {
  db.prepare('DELETE FROM texts WHERE seen < ?').run(now - KEEP.textDays * DAY);
  const cutoff = now - KEEP.rowDays * DAY;
  db.prepare('DELETE FROM events WHERE started < ?').run(cutoff);
  db.prepare('DELETE FROM runs WHERE started < ?').run(cutoff);
}

/** Stores a redacted text once under its hash and returns the hash, or null for no text. */
function putText(db, text, seen) {
  if (text === undefined || text === null) return null;
  const body = redact(String(text));
  const hash = sha256(body);
  db.prepare('INSERT INTO texts (hash, body, seen) VALUES (?, ?, ?) ON CONFLICT(hash) DO UPDATE SET seen = excluded.seen')
    .run(hash, body, seen);
  return hash;
}

function storeOf(db) {
  const startRunStmt = db.prepare(`INSERT INTO runs (id, project, issue, step, role, model, node, commit_sha, started)
    VALUES (@id, @project, @issue, @step, @role, @model, @node, @commit, @started)`);
  const endRunStmt = db.prepare(`UPDATE runs SET ended = @ended, outcome = @outcome, mode = @mode, cost = @cost,
    prompt_tokens = @promptTokens, cached_tokens = @cachedTokens, output_tokens = @outputTokens WHERE id = @id`);
  const addEventStmt = db.prepare(`INSERT INTO events (id, run_id, project, issue, step, kind, name, started, ended, status, data, input, output)
    VALUES (@id, @runId, @project, @issue, @step, @kind, @name, @started, @ended, @status, @data, @input, @output)`);
  const runStmt = db.prepare('SELECT * FROM runs WHERE id = ?');
  const eventsStmt = db.prepare('SELECT * FROM events WHERE project IS ? AND issue IS ? ORDER BY started, rowid');
  const textStmt = db.prepare('SELECT body FROM texts WHERE hash = ?');
  const textOf = (hash) => (hash === null ? null : textStmt.get(hash)?.body ?? null);

  return {
    startRun(r) {
      startRunStmt.run(redactAll({ ...r, issue: issueText(r.issue), commit: r.commit ?? null, node: r.node ?? null, model: r.model ?? null }));
    },
    endRun(id, r) {
      endRunStmt.run({
        id, ended: r.ended, outcome: r.outcome ?? null, mode: r.mode ?? null, cost: r.cost ?? null,
        promptTokens: r.promptTokens ?? null, cachedTokens: r.cachedTokens ?? null, outputTokens: r.outputTokens ?? null,
      });
    },
    addEvent(e) {
      const row = redactAll({
        id: e.id ?? randomUUID(), runId: e.runId ?? null, project: e.project ?? null, issue: issueText(e.issue), step: e.step ?? null,
        kind: e.kind, name: e.name ?? null, started: e.started, ended: e.ended, status: e.status ?? null, data: e.data ?? null,
      });
      db.exec('BEGIN');
      try {
        const input = putText(db, e.input, e.ended);
        const output = putText(db, e.output, e.ended);
        addEventStmt.run({
          ...row, data: row.data === null ? null : JSON.stringify(row.data), input, output,
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return row.id;
    },
    run(id) {
      return runStmt.get(id);
    },
    events({ project, issue }) {
      return eventsStmt.all(project ?? null, issueText(issue)).map((row) => ({
        ...row,
        data: row.data === null ? null : JSON.parse(row.data),
        input: textOf(row.input),
        output: textOf(row.output),
      }));
    },
    close() {
      db.close();
    },
  };
}
