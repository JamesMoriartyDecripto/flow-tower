import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { readCodexLog } from '../core/codex-log.ts';
import type { Subagent } from '../core/session-job.ts';
import { parseLines, type Raw, type SessionLog } from '../core/session-log.ts';
import { isObject, str } from '../core/trace-run.ts';

const AGENT_ID = /^[A-Za-z0-9-]+$/;

/** The subagents of a Codex session: the session file of each agent it started, and of each agent those started, read once each. */
export function codexSubagents(file: string, log: SessionLog, readText: (path: string) => string): Subagent[] {
  const dayFiles = dayFilesIn(file);
  const found: Subagent[] = [];
  const seen = new Set<string>();
  const visit = (parent: SessionLog) => {
    for (const id of startedIds(parent)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const path = AGENT_ID.test(id) ? dayFiles.find((p) => p.endsWith(`-${id}.jsonl`)) : undefined;
      if (path === undefined) continue;
      const text = readText(path);
      const sub = readCodexLog(text);
      found.push({ id, ...roleOf(text), log: sub });
      visit(sub);
    }
  };
  visit(log);
  return found;
}

function startedIds(log: SessionLog): string[] {
  return log.turns.flatMap((turn) => turn.tools.flatMap((tool) => tool.agentId ?? []));
}

function roleOf(text: string): { type: string; description?: string } {
  const payload = parseLines(text).find((line) => line.type === 'session_meta')?.payload;
  const meta: Raw = isObject(payload) ? payload : {};
  return { type: str(meta.agent_role) ?? 'subagent', description: str(meta.agent_path)?.split('/').at(-1) };
}

/** The session files under the sessions folder of `file`, when `file` sits in year/month/day folders; none otherwise. */
function dayFilesIn(file: string): string[] {
  const day = dirname(file);
  const month = dirname(day);
  const year = dirname(month);
  if (!/^\d{2}$/.test(basename(day)) || !/^\d{2}$/.test(basename(month)) || !/^\d{4}$/.test(basename(year))) return [];
  const sessions = dirname(year);
  if (!existsSync(sessions)) return [];
  return readdirSync(sessions, { encoding: 'utf8', recursive: true })
    .filter((rel) => rel.endsWith('.jsonl') && rel.split(sep).length === 4)
    .map((rel) => join(sessions, rel));
}
