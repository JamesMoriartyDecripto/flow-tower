/**
 * Read-only access to the trace store (tools/squad/trace-store.mjs). The store is written by the squad
 * runner and by `flow-tower record`; this reader only opens it, so the web view never creates, changes or locks the user's file.
 */
import { existsSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import type { TraceEventRow, TraceRunRow, TraceText } from '../core/trace.ts';
import { importSqlite } from './history/db.ts';

const TRACE_VERSION = 2;
const JOB_LIMIT = 500;
const BUSY_TIMEOUT_MS = 250;

/** One job of one source: its runs and events summed. `failed` counts runs whose outcome is not finish. */
export interface TraceJobSummary {
  source: string;
  tower: string | null;
  project: string | null;
  job: string | null;
  start: number;
  end: number | null;
  runs: number;
  cost: number | null;
  failed: number;
}

export interface TraceJobKey {
  source: string;
  project?: string | null;
  job?: string | null;
}

export interface TraceRows {
  runs: TraceRunRow[];
  events: TraceEventRow[];
}

export interface TraceReader {
  /** The latest jobs first, at most `limit` of them: 500 by default, `Infinity` for all. */
  jobs(limit?: number): TraceJobSummary[];
  rows(key: TraceJobKey): TraceRows;
  text(hash: string): string | undefined;
  close(): void;
}

type EventDbRow = Omit<TraceEventRow, 'data' | 'input' | 'output'> & {
  data: string | null;
  input: string | null;
  inputSize: number | null;
  output: string | null;
  outputSize: number | null;
};

/** A text whose body has expired keeps its hash and has no size. */
function textRef(hash: string | null, size: number | null): TraceText | null {
  if (hash === null) return null;
  return size === null ? { hash } : { hash, size };
}

function dataOf(data: string | null): unknown {
  if (data === null) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

/**
 * Opens the trace store at `path` read-only. Resolves to undefined when the file is missing, when this Node has
 * no node:sqlite, or when the store's schema version is not the one this reader knows.
 */
export async function openTraces(path: string): Promise<TraceReader | undefined> {
  if (!existsSync(path)) return undefined;
  const sqlite = await importSqlite();
  if (!sqlite) return undefined;
  const db = new sqlite.DatabaseSync(path, { readOnly: true });
  try {
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    if (db.prepare('PRAGMA user_version').get()?.user_version !== TRACE_VERSION) {
      db.close();
      return undefined;
    }
  } catch (error) {
    db.close();
    throw error;
  }
  return readerOf(db);
}

function readerOf(db: DatabaseSync): TraceReader {
  const jobsStmt = db.prepare(`
    SELECT source, COALESCE(MAX(CASE WHEN isRun THEN tower END), MAX(tower)) AS tower, project, job,
      MIN(started) AS start, MAX(ended) AS "end", SUM(isRun) AS runs, SUM(cost) AS cost,
      SUM(isRun AND outcome IS NOT NULL AND outcome <> 'finish') AS failed
    FROM (
      SELECT source, tower, project, job, started, ended, 1 AS isRun, cost, outcome FROM runs
      UNION ALL
      SELECT source, tower, project, job, started, ended, 0, NULL, NULL FROM events
    )
    GROUP BY source, project, job ORDER BY "end" DESC LIMIT ?`);
  const runsStmt = db.prepare(`
    SELECT id, source, tower, project, job, phase, agent, model, node, commit_sha AS commitSha, parent_id AS parentId,
      config_hash AS configHash, started, ended, outcome, mode, cost, prompt_tokens AS promptTokens,
      cached_tokens AS cachedTokens, output_tokens AS outputTokens
    FROM runs WHERE source IS ? AND project IS ? AND job IS ? ORDER BY started, rowid`);
  const eventsStmt = db.prepare(`
    SELECT e.id, e.source, e.tower, e.run_id AS runId, e.project, e.job, e.phase, e.kind, e.name, e.started, e.ended, e.status,
      e.data, e.input, length(ti.body) AS inputSize, e.output, length(tu.body) AS outputSize
    FROM events e LEFT JOIN texts ti ON ti.hash = e.input LEFT JOIN texts tu ON tu.hash = e.output
    WHERE e.source IS ? AND e.project IS ? AND e.job IS ? ORDER BY e.started, e.rowid`);
  const textStmt = db.prepare('SELECT body FROM texts WHERE hash = ?');

  return {
    jobs(limit = JOB_LIMIT) {
      return jobsStmt.all(limit === Infinity ? -1 : limit) as unknown as TraceJobSummary[];
    },
    rows({ source, project, job }) {
      const bind = [source, project ?? null, job ?? null];
      const events = (eventsStmt.all(...bind) as unknown as EventDbRow[]).map(
        ({ data, input, inputSize, output, outputSize, ...rest }) => ({
          ...rest,
          data: dataOf(data),
          input: textRef(input, inputSize),
          output: textRef(output, outputSize),
        }),
      );
      return { runs: runsStmt.all(...bind) as unknown as TraceRunRow[], events };
    },
    text(hash) {
      return (textStmt.get(hash) as { body: string } | undefined)?.body;
    },
    close() {
      db.close();
    },
  };
}
