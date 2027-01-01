import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openStore } from '../../tools/squad/trace-store.mjs';
import { cleanEnv } from './clean-env';

export const CLI = resolve('bin/flow-tower.js');
export const NOW = Date.now() - 3_600_000;
export const at = (seconds: number) => new Date(NOW + seconds * 1000).toISOString();
export const SECRET = 'sk-abcdefghijklmnopqrstuvwx';
export const USAGE_LINE = 'usage: flow-tower record claude-code|codex|pi <session.jsonl> --tower <tower> [--delivered <what> | --failed <why>] | record hermes <session id> --tower <tower> [--delivered <what> | --failed <why>] | record rows <file.json|->\n';

export const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';

/** One session with a title, a failing tool, a secret in a result, and two subagents: one with a node, one without. */
export function writeSession(dir: string) {
  const file = join(dir, 'abc.jsonl');
  writeFileSync(file, lines([
    { type: 'ai-title', aiTitle: 'Parser fails' },
    { type: 'user', timestamp: at(0), cwd: '/work/app', message: { role: 'user', content: 'fix the parser' } },
    { type: 'assistant', timestamp: at(1), message: { id: 'msg-1', model: 'model-x', stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 5 }, content: [
      { type: 'tool_use', id: 'call-agent', name: 'Agent', input: { prompt: 'check it' } },
      { type: 'tool_use', id: 'call-bash', name: 'Bash', input: { command: 'ls' } },
    ] } },
    { type: 'user', timestamp: at(2), toolUseResult: { agentId: 'a1' }, message: { role: 'user', content: [
      { type: 'tool_result', tool_use_id: 'call-agent', content: 'done', is_error: false },
    ] } },
    { type: 'user', timestamp: at(3), message: { role: 'user', content: [
      { type: 'tool_result', tool_use_id: 'call-bash', content: `token ${SECRET} leaked`, is_error: true },
    ] } },
    { type: 'assistant', timestamp: at(4), message: { id: 'msg-2', model: 'model-x', stop_reason: 'end_turn', usage: { input_tokens: 12, output_tokens: 6 }, content: [
      { type: 'text', text: 'all done' },
    ] } },
  ]));
  const sub = join(dir, 'abc', 'subagents');
  mkdirSync(sub, { recursive: true });
  for (const [id, agentType] of [['a1', 'code-reviewer'], ['a2', 'planner']]) {
    writeFileSync(join(sub, `agent-${id}.jsonl`), lines([
      { type: 'user', timestamp: at(1.5), message: { role: 'user', content: 'check it' } },
      { type: 'assistant', timestamp: at(1.8), message: { id: `${id}-1`, model: 'model-y', stop_reason: 'end_turn', usage: { input_tokens: 3, output_tokens: 2 }, content: [
        { type: 'text', text: 'reviewed' },
      ] } },
    ]));
    writeFileSync(join(sub, `agent-${id}.meta.json`), JSON.stringify({ agentType, description: 'check the change' }));
  }
  return file;
}

export async function storedJob(home: string, job: string, project: string | null = 'app', source = 'claude-code') {
  const store = await openStore(join(home, 'runs.db'));
  try {
    return { runs: store.runs({ source, project, job }), events: store.events({ source, project, job }) };
  } finally {
    store.close();
  }
}

/** The case helpers for one test file, whose cases live under its own `root`. */
export function recordHelpers(root: string) {
  let cases = 0;

  /** A fresh user folder and project folder for one case; tracing is on unless `tracing` is false. */
  function caseFolders({ tracing = true } = {}) {
    const n = cases++;
    const home = join(root, `home-${n}`);
    const dir = join(root, `case-${n}`);
    mkdirSync(home, { recursive: true });
    mkdirSync(join(dir, 'towers'), { recursive: true });
    if (tracing) writeFileSync(join(home, 'config.json'), '{ "tracing": true }\n');
    writeFileSync(join(dir, 'towers', 'reviewed.tower.yaml'), [
      'name: Reviewed',
      'layers:',
      '  - id: top',
      '    title: Top',
      '    nodes:',
      '      - { id: lead, match: ["agent:main"] }',
      '  - id: bottom',
      '    title: Bottom',
      '    nodes:',
      '      - { id: review, match: ["agent:code-reviewer"] }',
      '',
    ].join('\n'));
    return { home, dir };
  }

  function flow(home: string, args: string[], input = '', extra: NodeJS.ProcessEnv = {}) {
    const env = cleanEnv({ FLOW_TOWER_HOME: home, ...extra });
    delete env.SQUAD_LEDGER;
    return spawnSync(process.execPath, [CLI, 'record', ...args], { cwd: root, encoding: 'utf8', timeout: 30_000, input, env });
  }

  return { caseFolders, flow };
}
