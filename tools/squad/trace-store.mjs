// Local, optional record of what each squad job did. It holds prompts and tool results, so it is private,
// redacted before it is written, and pruned by age.
import { chmodSync, existsSync, mkdirSync, closeSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { redact, redactAll } from './redact.mjs';

/** How long texts and rows are kept, in days, counted from `now` at open. */
export const KEEP = { textDays: 14, rowDays: 395 };
const DAY = 86_400_000;
const SCHEMA_VERSION = 2;
const SQLITE_BUSY = 5;
const BUSY_RETRY_MS = 25;
const BUSY_LIMIT_MS = 1000;
const BUSY_TIMEOUT_MS = 2000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS texts (hash TEXT PRIMARY KEY, body TEXT NOT NULL, seen INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, source TEXT NOT NULL, tower TEXT, project TEXT, job TEXT, phase TEXT, agent TEXT, model TEXT, node TEXT,
    commit_sha TEXT, parent_id TEXT, config_hash TEXT, started INTEGER NOT NULL, ended INTEGER, outcome TEXT, mode TEXT, cost REAL,
    prompt_tokens INTEGER, cached_tokens INTEGER, output_tokens INTEGER)`,
  `CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, source TEXT NOT NULL, tower TEXT, run_id TEXT, project TEXT, job TEXT, phase TEXT, kind TEXT NOT NULL,
    name TEXT, started INTEGER NOT NULL, ended INTEGER NOT NULL, status TEXT, data TEXT, input TEXT, output TEXT)`,
  `CREATE INDEX IF NOT EXISTS runs_by_job ON runs(source, project, job, started)`,
  `CREATE INDEX IF NOT EXISTS events_by_job ON events(source, project, job, started)`,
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
const asText = (value) => (value === undefined || value === null ? null : String(value));
const redactId = (id) => (id === undefined || id === null ? id : redact(String(id)));
const prepareJob = ({ source, project, tower, job, runs, events }) => ({
  ...redactAll({ source, project: project ?? null, tower: tower ?? null, job: asText(job) }),
  runs: runs.map((r) => ({ ...r, id: redactId(r.id), parentId: redactId(r.parentId) })),
  events: events.map((e) => ({ ...e, id: e.id === undefined ? randomUUID() : redactId(e.id), runId: redactId(e.runId) })),
});

/**
 * Opens (creating if needed) the trace store at `path` and returns it. Refuses a file with a newer schema.
 * Prunes rows and texts past KEEP relative to `now`.
 *
 * A runs row is one run of an agent: one model session, with the id of the run that started it (parentId) when it
 * has one. An events row is one step of a run, or of a job with no run: a model call, a tool call, an input, a check,
 * a finding or a decision. Every row names its source, the system that wrote it, and its job within that source.
 */
export async function openStore(path, now = Date.now()) {
  const { DatabaseSync } = await loadSqlite();
  const dir = dirname(path);
  if (!existsSync(dir)) { mkdirSync(dir, { recursive: true, mode: 0o700 }); ownerOnly(dir, 0o700); }
  prepareFile(path);
  const deadline = Date.now() + BUSY_LIMIT_MS;
  for (;;) {
    try {
      return storeOf(openPrepared(DatabaseSync, path, now));
    } catch (err) {
      if (err.errcode !== SQLITE_BUSY || Date.now() >= deadline) throw err;
      await new Promise((done) => setTimeout(done, BUSY_RETRY_MS));
    }
  }
}

/**
 * One attempt at opening and preparing the file. SQLite can answer SQLITE_BUSY at once, without waiting for
 * busy_timeout, while another connection switches the file to WAL, so openStore retries that code.
 */
function openPrepared(DatabaseSync, path, now) {
  const db = new DatabaseSync(path);
  try {
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA synchronous = NORMAL');
    db.exec('PRAGMA secure_delete = ON');
    migrate(db, path);
    for (const suffix of ['-wal', '-shm']) if (existsSync(`${path}${suffix}`)) ownerOnly(`${path}${suffix}`, 0o600);
    prune(db, now);
    return db;
  } catch (err) {
    db.close();
    throw err;
  }
}

/**
 * Brings the file to SCHEMA_VERSION in one write transaction. The version is read inside it, so a process that waits
 * for the lock finds the move done and changes nothing. A version 1 file gets the tower column; its dev-squad rows
 * take the name of that system.
 */
function migrate(db, path) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > SCHEMA_VERSION) {
      throw new Error(`trace store ${path} has schema version ${version}, newer than ${SCHEMA_VERSION}; refusing to open it`);
    }
    if (version === 1) {
      db.exec('ALTER TABLE runs ADD COLUMN tower TEXT');
      db.exec('ALTER TABLE events ADD COLUMN tower TEXT');
      db.exec(`UPDATE runs SET tower = 'Dev Squad' WHERE source = 'dev-squad'`);
      db.exec(`UPDATE events SET tower = 'Dev Squad' WHERE source = 'dev-squad'`);
    }
    for (const sql of SCHEMA) db.exec(sql);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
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
  db.prepare('INSERT INTO texts (hash, body, seen) VALUES (?, ?, ?) ON CONFLICT(hash) DO UPDATE SET seen = max(seen, excluded.seen)')
    .run(hash, body, seen);
  return hash;
}

function inTransaction(db, begin, work) {
  db.exec(begin);
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function storeOf(db) {
  const startRunStmt = db.prepare(`INSERT INTO runs (id, source, tower, project, job, phase, agent, model, node, commit_sha, parent_id, config_hash, started)
    VALUES (@id, @source, @tower, @project, @job, @phase, @agent, @model, @node, @commit, @parentId, @configHash, @started)`);
  const endRunStmt = db.prepare(`UPDATE runs SET ended = @ended, outcome = @outcome, mode = @mode, cost = @cost,
    prompt_tokens = @promptTokens, cached_tokens = @cachedTokens, output_tokens = @outputTokens WHERE id = @id`);
  const addEventStmt = db.prepare(`INSERT INTO events (id, source, tower, run_id, project, job, phase, kind, name, started, ended, status, data, input, output)
    VALUES (@id, @source, @tower, @runId, @project, @job, @phase, @kind, @name, @started, @ended, @status, @data, @input, @output)`);
  const runStmt = db.prepare('SELECT * FROM runs WHERE id = ?');
  const deleteEventsStmt = db.prepare('DELETE FROM events WHERE source IS ? AND project IS ? AND job IS ?');
  const deleteRunsStmt = db.prepare('DELETE FROM runs WHERE source IS ? AND project IS ? AND job IS ?');
  const deleteEventsOfJobStmt = db.prepare('DELETE FROM events WHERE source IS ? AND job IS ?');
  const deleteRunsOfJobStmt = db.prepare('DELETE FROM runs WHERE source IS ? AND job IS ?');
  const runsStmt = db.prepare('SELECT * FROM runs WHERE source IS ? AND project IS ? AND job IS ? ORDER BY started, rowid');
  const eventsStmt = db.prepare('SELECT * FROM events WHERE source IS ? AND project IS ? AND job IS ? ORDER BY started, rowid');
  const textStmt = db.prepare('SELECT body FROM texts WHERE hash = ?');
  const textOf = (hash) => (hash === null ? null : textStmt.get(hash)?.body ?? null);

  const startRun = (r) => {
    startRunStmt.run(redactAll({
      ...r, job: asText(r.job), tower: r.tower ?? null, phase: r.phase ?? null, project: r.project ?? null, agent: r.agent ?? null,
      commit: r.commit ?? null, node: r.node ?? null, model: r.model ?? null,
      parentId: r.parentId ?? null, configHash: r.configHash ?? null,
    }));
  };
  const endRun = (id, r) => {
    endRunStmt.run({
      id, ended: r.ended ?? null, outcome: r.outcome ?? null, mode: r.mode ?? null, cost: r.cost ?? null,
      promptTokens: r.promptTokens ?? null, cachedTokens: r.cachedTokens ?? null, outputTokens: r.outputTokens ?? null,
    });
  };
  const writeEvent = (e) => {
    const row = redactAll({
      id: e.id ?? randomUUID(), source: e.source, tower: e.tower ?? null, runId: e.runId ?? null, project: e.project ?? null, job: asText(e.job), phase: e.phase ?? null,
      kind: e.kind, name: e.name ?? null, started: e.started, ended: e.ended, status: e.status ?? null, data: e.data ?? null,
    });
    const input = putText(db, e.input, e.ended);
    const output = putText(db, e.output, e.ended);
    addEventStmt.run({
      ...row, data: row.data === null ? null : JSON.stringify(row.data), input, output,
    });
    return row.id;
  };

  return {
    startRun,
    endRun,
    addEvent(e) {
      return inTransaction(db, 'BEGIN', () => writeEvent(e));
    },
    /**
     * Replaces the stored runs and events of each job in one transaction. `jobs` is a list of
     * `{ source, project, tower, job, runs, events }`; a run carries the fields of startRun and endRun, an event those
     * of addEvent. The four job fields win over the same fields on a run or an event. A job replaces the rows with the
     * same source, project and job; with `anyProject` it replaces the rows with the same source and job in every
     * project, for a source whose job names are unique by themselves. An id that another job holds makes the insert
     * throw, and nothing is written.
     */
    replaceJobs(jobs, { anyProject = false } = {}) {
      inTransaction(db, 'BEGIN IMMEDIATE', () => {
        const prepared = jobs.map(prepareJob);
        for (const { source, project, job } of prepared) {
          if (anyProject) {
            deleteEventsOfJobStmt.run(source, job);
            deleteRunsOfJobStmt.run(source, job);
          } else {
            deleteEventsStmt.run(source, project, job);
            deleteRunsStmt.run(source, project, job);
          }
        }
        for (const { source, project, tower, job, runs, events } of prepared) {
          const scope = { source, project, tower, job };
          for (const { ended, outcome, mode, cost, promptTokens, cachedTokens, outputTokens, ...start } of runs) {
            startRun({ ...start, ...scope });
            endRun(start.id, { ended, outcome, mode, cost, promptTokens, cachedTokens, outputTokens });
          }
          for (const e of events) writeEvent({ ...e, ...scope });
        }
      });
    },
    run(id) {
      return runStmt.get(id);
    },
    runs({ source, project, job }) {
      return runsStmt.all(source ?? null, project ?? null, asText(job));
    },
    events({ source, project, job }) {
      return eventsStmt.all(source ?? null, project ?? null, asText(job)).map((row) => ({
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
