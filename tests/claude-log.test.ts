import { describe, expect, it } from 'vitest';
import { readClaudeLog } from '../src/core/claude-log';

const at = (time: string) => Date.parse(`2030-01-01T${time}Z`);
const line = (value: unknown) => JSON.stringify(value);
const title = line({ type: 'ai-title', aiTitle: 'Fix the cart' });
const prompt = (time: string, text: string, extra: Record<string, unknown> = {}) =>
  line({ type: 'user', timestamp: `2030-01-01T${time}Z`, cwd: '/work/shop', origin: { kind: 'human' }, message: { role: 'user', content: text }, ...extra });
const usage = { input_tokens: 2, cache_creation_input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 30 };
const assistant = (time: string, id: string, content: unknown[], stop = 'tool_use') =>
  line({ type: 'assistant', timestamp: `2030-01-01T${time}Z`, message: { id, model: 'model-a', stop_reason: stop, usage, content } });
const readCall = assistant('10:00:06.000', 'msg_1', [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'src/cart.ts' } }]);
const readResult = (time: string, content: unknown, isError = false) =>
  line({ type: 'user', timestamp: `2030-01-01T${time}Z`, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content, is_error: isError }] }, toolUseResult: { agentId: 'a1b2' } });

describe('readClaudeLog', () => {
  it('reads the title, the cwd, a turn with one counted request and one done tool', () => {
    const log = readClaudeLog([title, prompt('10:00:00.000', 'Fix the cart'), assistant('10:00:05.000', 'msg_1', [{ type: 'text', text: 'I look at it.' }]), readCall, readResult('10:00:08.000', 'export const total = 1;')].join('\n'));
    expect(log.title).toBe('Fix the cart');
    expect(log.cwd).toBe('/work/shop');
    expect(log.turns).toEqual([
      {
        started: at('10:00:00.000'),
        ended: at('10:00:08.000'),
        finished: false,
        prompt: 'Fix the cart',
        origin: 'human',
        requests: [{ id: 'msg_1', model: 'model-a', started: at('10:00:00.000'), ended: at('10:00:06.000'), stopReason: 'tool_use', promptTokens: 152, cachedTokens: 50, outputTokens: 30, text: 'I look at it.' }],
        tools: [{ id: 't1', name: 'Read', input: { file_path: 'src/cart.ts' }, started: at('10:00:06.000'), ended: at('10:00:08.000'), done: true, failed: false, output: 'export const total = 1;', agentId: 'a1b2' }],
      },
    ]);
  });

  it('marks a turn finished with its report when the last request ends with end_turn', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Fix the cart'), readCall, readResult('10:00:08.000', 'ok'), assistant('10:00:09.000', 'msg_2', [{ type: 'text', text: 'Done.' }], 'end_turn')].join('\n'));
    expect(log.turns[0].finished).toBe(true);
    expect(log.turns[0].report).toBe('Done.');
    expect(log.turns[0].requests.map((r) => r.id)).toEqual(['msg_1', 'msg_2']);
  });

  it('opens a second turn at a second prompt', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'one'), assistant('10:00:05.000', 'msg_1', [{ type: 'text', text: 'ok' }], 'end_turn'), prompt('10:05:00.000', 'two')].join('\n'));
    expect(log.turns.map((t) => t.prompt)).toEqual(['one', 'two']);
  });

  it('opens a turn with the origin of an injected prompt that has one', () => {
    const log = readClaudeLog(prompt('10:00:00.000', 'hello from a peer', { isMeta: true, origin: { kind: 'peer' } }));
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0].origin).toBe('peer');
  });

  it('opens no turn for a program text or a compact summary', () => {
    const log = readClaudeLog([
      line({ type: 'user', timestamp: '2030-01-01T10:00:00.000Z', isMeta: true, message: { role: 'user', content: [{ type: 'text', text: 'text added by the program' }] } }),
      line({ type: 'user', timestamp: '2030-01-01T10:00:01.000Z', isCompactSummary: true, message: { role: 'user', content: 'summary' } }),
    ].join('\n'));
    expect(log.turns).toEqual([]);
  });

  it('marks a failed tool as failed and done', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Fix'), readCall, readResult('10:00:08.000', 'no such file', true)].join('\n'));
    expect(log.turns[0].tools[0]).toMatchObject({ done: true, failed: true, output: 'no such file' });
  });

  it('keeps a tool without a result as not done, ending when it started', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Fix'), readCall].join('\n'));
    expect(log.turns[0].tools[0]).toMatchObject({ done: false, failed: false, started: at('10:00:06.000'), ended: at('10:00:06.000') });
  });

  it('closes the tool of an earlier turn when its result comes after a later prompt', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'one'), readCall, prompt('10:01:00.000', 'two'), readResult('10:01:05.000', 'late')].join('\n'));
    expect(log.turns[0].tools[0]).toMatchObject({ done: true, output: 'late' });
    expect(log.turns[1].tools).toEqual([]);
  });

  it('shows an image in a result by its type, never by its data', () => {
    const data = 'iVBORw0KGgoAAAANSUhEUg';
    const log = readClaudeLog([prompt('10:00:00.000', 'Fix'), readCall, readResult('10:00:08.000', [{ type: 'text', text: 'shot' }, { type: 'image', source: { type: 'base64', data } }])].join('\n'));
    expect(log.turns[0].tools[0].output).toBe('shot\n[image]');
    expect(JSON.stringify(log)).not.toContain(data);
  });

  it('keeps the text of a request but never its thinking', () => {
    const secret = 'private reasoning';
    const log = readClaudeLog([prompt('10:00:00.000', 'Fix'), assistant('10:00:05.000', 'msg_1', [{ type: 'thinking', thinking: secret }, { type: 'text', text: 'Visible.' }], 'end_turn')].join('\n'));
    expect(log.turns[0].requests[0].text).toBe('Visible.');
    expect(JSON.stringify(log)).not.toContain(secret);
  });

  it('skips a cut last line and keeps the turns before it', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Fix'), '{"type":"assistant","timest'].join('\n'));
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0].requests).toEqual([]);
  });

  it('opens no turn for a user line whose text is empty or only spaces', () => {
    const log = readClaudeLog([prompt('10:00:00.000', ''), prompt('10:00:01.000', '   ')].join('\n'));
    expect(log.turns).toEqual([]);
  });

  it('adds no blank prompt to the turn before it', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Fix the cart'), prompt('10:00:01.000', '  '), assistant('10:00:05.000', 'msg_1', [{ type: 'text', text: 'ok' }], 'end_turn')].join('\n'));
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0].prompt).toBe('Fix the cart');
  });

  it('gives no turns for an empty text', () => {
    expect(readClaudeLog('')).toEqual({ turns: [] });
  });

  const handback = (time: string, id: string, message: unknown) =>
    assistant(time, id, [{ type: 'tool_use', id: 'h1', name: 'SubagentHandback', input: { message } }]);
  const handbackResult = (time: string, isError = false) =>
    line({ type: 'user', timestamp: `2030-01-01T${time}Z`, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'h1', content: 'ok', is_error: isError }] } });

  it('marks a turn that ends with a handback finished, with its message as the report', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Check it'), handback('10:00:05.000', 'msg_1', 'Checked: all good'), handbackResult('10:00:06.000')].join('\n'));
    expect(log.turns[0]).toMatchObject({ finished: true, report: 'Checked: all good' });
  });

  it('leaves a turn whose handback failed unfinished', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Check it'), handback('10:00:05.000', 'msg_1', 'Checked'), handbackResult('10:00:06.000', true)].join('\n'));
    expect(log.turns[0]).toMatchObject({ finished: false, report: undefined });
  });

  it('leaves a turn whose handback has no result unfinished', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'Check it'), handback('10:00:05.000', 'msg_1', 'Checked')].join('\n'));
    expect(log.turns[0].finished).toBe(false);
  });

  it('leaves a turn unfinished when another tool follows the handback', () => {
    const later = assistant('10:00:08.000', 'msg_2', [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'a.ts' } }]);
    const log = readClaudeLog([prompt('10:00:00.000', 'Check it'), handback('10:00:05.000', 'msg_1', 'Checked'), handbackResult('10:00:06.000'), later].join('\n'));
    expect(log.turns[0].finished).toBe(false);
  });

  it('joins a prompt that comes before any answer to the one before it, human wins the origin', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'first', { origin: { kind: 'peer' } }), prompt('10:00:01.000', 'second'), assistant('10:00:05.000', 'msg_1', [{ type: 'text', text: 'ok' }], 'end_turn')].join('\n'));
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0]).toMatchObject({ prompt: 'first\n\nsecond', origin: 'human' });
  });

  it('keeps task-notification when the joined prompt is from a peer', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'done', { origin: { kind: 'task-notification' } }), prompt('10:00:01.000', 'more', { origin: { kind: 'peer' } })].join('\n'));
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0].origin).toBe('task-notification');
  });

  it('opens a new turn at a prompt that comes after a request', () => {
    const log = readClaudeLog([prompt('10:00:00.000', 'one'), assistant('10:00:05.000', 'msg_1', [{ type: 'text', text: 'ok' }], 'end_turn'), prompt('10:00:06.000', 'two')].join('\n'));
    expect(log.turns.map((t) => t.prompt)).toEqual(['one', 'two']);
  });
});
