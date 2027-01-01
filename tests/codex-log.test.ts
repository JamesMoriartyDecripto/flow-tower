import { describe, expect, it } from 'vitest';
import { readCodexLog } from '../src/core/codex-log';

const stamp = (time: string) => `2030-01-01T${time}Z`;
const at = (time: string) => Date.parse(stamp(time));
const line = (value: unknown) => JSON.stringify(value);
const meta = line({ timestamp: stamp('10:00:00.000'), type: 'session_meta', payload: { cwd: '/work/shop' } });
const event = (time: string, type: string, turn: string, fields: Record<string, unknown> = {}) =>
  line({ timestamp: stamp(time), type: 'event_msg', payload: { type, turn_id: turn, ...fields } });
const item = (time: string, turn: string, fields: Record<string, unknown>, span: [string, string] = [time, time]) =>
  event(time, 'item_completed', turn, { started_at_ms: at(span[0]), completed_at_ms: at(span[1]), item: fields });
const usage = (time: string, turn: string, response: string, tokens: Record<string, unknown>) =>
  line({ timestamp: stamp(time), type: 'token_usage_record', payload: { turn_id: turn, response_id: response, model: 'model-a', usage: tokens } });

const firstTurn = [
  meta,
  event('10:00:01.000', 'task_started', 't1'),
  line({ timestamp: stamp('10:00:01.100'), type: 'turn_context', payload: { turn_id: 't1', model: 'model-a' } }),
  item('10:00:02.000', 't1', { type: 'UserMessage', id: 'u1', content: [{ type: 'text', text: 'List the files' }] }),
  item('10:00:02.500', 't1', { type: 'AgentMessage', id: 'm1', content: [{ type: 'Text', text: 'Listing.' }] }),
  item('10:00:04.000', 't1', { type: 'CommandExecution', id: 'c1', command: ['ls', '-1'], status: 'completed', exit_code: 0, aggregated_output: 'a.ts\nb.ts' }, ['10:00:03.000', '10:00:04.000']),
  usage('10:00:05.000', 't1', 'resp_1', { input_tokens: 100, cached_input_tokens: 40, output_tokens: 20 }),
  item('10:00:07.000', 't1', { type: 'CommandExecution', id: 'c2', command: ['npm', 'test'], status: 'completed', exit_code: 1, aggregated_output: 'fail' }, ['10:00:06.000', '10:00:07.000']),
  item('10:00:08.000', 't1', { type: 'FileChange', id: 'f1', changes: { 'src/a.ts': { type: 'update' }, 'src/b.ts': { type: 'add' } }, status: 'completed', stdout: 'patched', stderr: '' }, ['10:00:07.500', '10:00:08.000']),
  item('10:00:09.000', 't1', { type: 'Extension', id: 'w1', kind: 'web.search', query: 'zod docs' }, ['10:00:08.500', '10:00:09.000']),
  item('10:00:09.500', 't1', { type: 'AgentMessage', id: 'm2', content: [{ type: 'Text', text: 'Done with the change.' }] }),
  usage('10:00:10.000', 't1', 'resp_2', { input_tokens: 120, cached_input_tokens: 0, output_tokens: 5 }),
  event('10:00:11.000', 'task_complete', 't1', { last_agent_message: 'All set.' }),
  event('10:01:00.000', 'task_started', 't2'),
  event('10:01:02.000', 'turn_aborted', 't2', { reason: 'interrupted' }),
];

describe('readCodexLog', () => {
  it('reads the cwd and a turn with its prompt, requests and tools', () => {
    const log = readCodexLog(firstTurn.join('\n'));
    expect(log.cwd).toBe('/work/shop');
    expect(log.turns[0]).toEqual({
      started: at('10:00:01.000'),
      ended: at('10:00:11.000'),
      finished: true,
      prompt: 'List the files',
      origin: 'human',
      report: 'All set.',
      requests: [
        { id: 'resp_1', model: 'model-a', started: at('10:00:04.000'), ended: at('10:00:05.000'), promptTokens: 100, cachedTokens: 40, outputTokens: 20, text: 'Listing.' },
        { id: 'resp_2', model: 'model-a', started: at('10:00:09.000'), ended: at('10:00:10.000'), promptTokens: 120, cachedTokens: 0, outputTokens: 5, text: 'Done with the change.' },
      ],
      tools: [
        { id: 'c1', name: 'shell', input: { command: 'ls -1' }, started: at('10:00:03.000'), ended: at('10:00:04.000'), done: true, failed: false, output: 'a.ts\nb.ts' },
        { id: 'c2', name: 'shell', input: { command: 'npm test' }, started: at('10:00:06.000'), ended: at('10:00:07.000'), done: true, failed: true, output: 'fail' },
        { id: 'f1', name: 'apply_patch', input: { path: 'src/a.ts', files: ['src/a.ts', 'src/b.ts'] }, started: at('10:00:07.500'), ended: at('10:00:08.000'), done: true, failed: false, output: 'patched' },
        { id: 'w1', name: 'web.search', input: { query: 'zod docs' }, started: at('10:00:08.500'), ended: at('10:00:09.000'), done: true, failed: false },
      ],
    });
  });

  it('keeps an aborted turn without a prompt as stopped', () => {
    const log = readCodexLog(firstTurn.join('\n'));
    expect(log.turns[1]).toEqual({
      started: at('10:01:00.000'),
      ended: at('10:01:02.000'),
      finished: false,
      stopped: true,
      prompt: '',
      origin: 'codex',
      requests: [],
      tools: [],
    });
  });

  it('takes the id of the session from its session_meta', () => {
    const log = readCodexLog([
      line({ timestamp: stamp('10:00:00.000'), type: 'session_meta', payload: { id: 'cx-9', cwd: '/work/shop' } }),
      event('10:00:01.000', 'task_started', 't1'),
    ].join('\n'));
    expect(log.id).toBe('cx-9');
  });

  it('skips an unknown line, a broken line and a line of a turn it never opened', () => {
    const log = readCodexLog([
      meta,
      event('10:00:01.000', 'task_started', 't1'),
      line({ timestamp: stamp('10:00:02.000'), type: 'event_msg', payload: { type: 'something_new', turn_id: 't1' } }),
      '{"timestamp":"2030-01-01T10:00:03.000Z","type":',
      item('10:00:04.000', 'other', { type: 'UserMessage', id: 'u9', content: [{ type: 'text', text: 'lost' }] }),
    ].join('\n'));
    expect(log.turns).toEqual([
      { started: at('10:00:01.000'), ended: at('10:00:01.000'), finished: false, prompt: '', origin: 'codex', requests: [], tools: [] },
    ]);
  });

  it('adds nothing for a response item, which repeats the items', () => {
    const log = readCodexLog([
      event('10:00:01.000', 'task_started', 't1'),
      line({ timestamp: stamp('10:00:02.000'), type: 'response_item', payload: { turn_id: 't1', type: 'message', content: [{ type: 'output_text', text: 'repeat' }] } }),
    ].join('\n'));
    expect(log.turns[0]).toMatchObject({ ended: at('10:00:01.000'), requests: [], tools: [] });
  });

  it('skips the lines a subagent copied from its parent, and reads its own turns', () => {
    const log = readCodexLog([
      line({ ordinal: 0, timestamp: stamp('10:00:00.000'), type: 'session_meta', payload: { id: 'cx-child', cwd: '/work/shop', agent_path: '/root/cart', agent_role: null, subagent_history_start_ordinal: 4 } }),
      line({ ordinal: 1, timestamp: stamp('10:00:01.000'), type: 'event_msg', payload: { type: 'task_started', turn_id: 't-copy' } }),
      line({ ordinal: 2, timestamp: stamp('10:00:02.000'), type: 'session_meta', payload: { id: 'cx-parent' } }),
      line({ ordinal: 3, timestamp: stamp('10:00:03.000'), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't-copy', item: { type: 'UserMessage', id: 'u-copy', content: [{ type: 'text', text: 'Copied prompt' }] } } }),
      line({ ordinal: 4, timestamp: stamp('10:00:04.000'), type: 'event_msg', payload: { type: 'task_started', turn_id: 't-own' } }),
      line({ ordinal: 5, timestamp: stamp('10:00:05.000'), type: 'event_msg', payload: { type: 'item_completed', turn_id: 't-own', item: { type: 'UserMessage', id: 'u-own', content: [{ type: 'text', text: 'Own prompt' }] } } }),
      line({ ordinal: 6, timestamp: stamp('10:00:06.000'), type: 'event_msg', payload: { type: 'task_complete', turn_id: 't-own', last_agent_message: 'Done' } }),
    ].join('\n'));
    expect(log.id).toBe('cx-child');
    expect(log.turns).toEqual([
      { started: at('10:00:04.000'), ended: at('10:00:06.000'), finished: true, prompt: 'Own prompt', origin: 'human', report: 'Done', requests: [], tools: [] },
    ]);
  });

  it('makes a started subagent a tool named subagent with its agent id, and adds nothing when it completes', () => {
    const log = readCodexLog([
      meta,
      event('10:00:01.000', 'task_started', 't1'),
      item('10:00:02.000', 't1', { type: 'SubAgentActivity', id: 'sa-1', kind: 'started', agent_thread_id: 'ag-1', agent_path: '/root/cart' }),
      item('10:00:03.000', 't1', { type: 'SubAgentActivity', id: 'sa-2', kind: 'completed', agent_thread_id: 'ag-1', agent_path: '/root/cart' }),
    ].join('\n'));
    expect(log.turns[0].tools).toEqual([
      { id: 'sa-1', name: 'subagent', input: { agent: '/root/cart' }, started: at('10:00:02.000'), ended: at('10:00:02.000'), done: true, failed: false, agentId: 'ag-1' },
    ]);
  });

  it('leaves the tokens of a usage without numbers undefined', () => {
    const log = readCodexLog([
      event('10:00:01.000', 'task_started', 't1'),
      usage('10:00:02.000', 't1', 'resp_1', { input_tokens: 'many' }),
    ].join('\n'));
    expect(log.turns[0].requests).toEqual([
      { id: 'resp_1', model: 'model-a', started: at('10:00:01.000'), ended: at('10:00:02.000'), promptTokens: undefined, cachedTokens: undefined, outputTokens: undefined },
    ]);
  });
});
