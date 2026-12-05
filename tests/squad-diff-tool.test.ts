import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// Same mocked-fetch harness as squad-grep-tool.test.ts: no socket, scripted replies.
const FIXTURE = `
import { readFileSync, appendFileSync } from 'node:fs';
const replies = JSON.parse(readFileSync(process.env.SQUAD_MOCK_REPLIES, 'utf8'));
let i = 0;
globalThis.fetch = async (url, init) => {
  appendFileSync(process.env.SQUAD_MOCK_REQUESTS, JSON.stringify({ messages: JSON.parse(init.body).messages }) + '\\n');
  const message = replies[Math.min(i, replies.length - 1)];
  i++;
  return new Response(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }], usage: { cost: 0.001, prompt_tokens: 10 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
`;

const call = (id: string, name: string, args: unknown) => ({ role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });

describe('squad diff tool (#478)', () => {
  it('returns a/ and b/ headers without color whatever the git config', { timeout: 20000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'squad-diff-tool-'));
    const repo = join(dir, 'repo');
    const git = (...a: string[]) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, encoding: 'utf8' });
    mkdirSync(join(repo, 'tools'), { recursive: true });
    git('init', '-q', '-b', 'main');
    git('config', 'diff.mnemonicprefix', 'true');
    git('config', 'diff.noprefix', 'true');
    git('config', 'color.ui', 'always');
    writeFileSync(join(repo, 'tools', 'a.txt'), 'a\n');
    git('add', '.');
    git('commit', '-q', '-m', 'first');
    writeFileSync(join(repo, 'tools', 'a.txt'), 'b\n');
    git('commit', '-q', '-am', 'second');
    const task = join(dir, 'task.md');
    writeFileSync(task, 'Review.');
    writeFileSync(join(dir, 'replies.json'), JSON.stringify([call('d1', 'run', { command: 'diff' }), call('f1', 'finish', { report: JSON.stringify({ verdict: 'approve', findings: [] }) })]));
    writeFileSync(join(dir, 'mock-fetch.mjs'), FIXTURE);
    const env: Record<string, string> = {
      ...(process.env as Record<string, string>),
      FLOW_TOWER_HOME: dir,
      FLOW_TOWER_URL: 'http://127.0.0.1:1',
      SQUAD_LEDGER: join(dir, 'ledger.jsonl'),
      SQUAD_MOCK_REQUESTS: join(dir, 'requests.jsonl'),
      SQUAD_MOCK_REPLIES: join(dir, 'replies.json'),
      OPENROUTER_API_KEY: 'test-key',
    };
    delete env.FLOW_TOWER_CLI;
    delete env.SQUAD_PACE;
    const args = ['--import', pathToFileURL(join(dir, 'mock-fetch.mjs')).href, 'tools/squad/run.mjs', '--model', 'vendor-a/model-x', '--node', 'specialists.reviewer', '--task', task, '--role', 'reviewer', '--loop', '--repo', repo, '--base', 'HEAD~1', '--write', 'tools'];
    await new Promise((resolve) => { execFile('node', args, { env, encoding: 'utf8', timeout: 20_000 }, resolve); });
    const messages: { role: string; content: string | null }[] = JSON.parse(readFileSync(join(dir, 'requests.jsonl'), 'utf8').trim().split('\n')[1]).messages;
    const content = messages.find((m) => m.role === 'tool')?.content ?? '';
    expect(content).toContain('diff --git a/');
    expect(content).not.toContain('\x1b');
  });
});
