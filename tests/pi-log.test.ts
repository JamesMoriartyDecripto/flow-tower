import { describe, expect, it } from 'vitest';
import { readPiLog } from '../src/core/pi-log';

const stamp = (time: string) => `2030-01-01T${time}Z`;
const at = (time: string) => Date.parse(stamp(time));
const line = (value: unknown) => JSON.stringify(value);
const usage = (tokens: Record<string, unknown>) => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { total: 0, totalFromProvider: false },
  ...tokens,
});
const assistant = (time: string, message: Record<string, unknown>) =>
  line({ type: 'message', timestamp: stamp(time), message: { role: 'assistant', model: 'model-a', ...message } });
const user = (time: string, content: unknown) => line({ type: 'message', timestamp: stamp(time), message: { role: 'user', content } });

const session = [
  line({ type: 'session', version: 3, cwd: '/work/shop' }),
  line({ type: 'model_change', timestamp: stamp('10:00:00.000') }),
  user('10:00:01.000', 'Fix the build'),
  assistant('10:00:03.000', {
    responseId: 'resp_1',
    timestamp: at('10:00:02.000'),
    stopReason: 'toolUse',
    usage: usage({ input: 100, cacheRead: 40, cacheWrite: 10, output: 20, totalTokens: 170, cost: { total: 0.002, totalFromProvider: true } }),
    content: [
      { type: 'thinking', thinking: 'looking' },
      { type: 'toolCall', id: 'call_1', name: 'read', arguments: { path: '/work/shop/src/a.ts' } },
      { type: 'toolCall', id: 'call_2', name: 'bash', arguments: { command: 'npm test' } },
    ],
  }),
  line({
    type: 'message',
    timestamp: stamp('10:00:04.000'),
    message: { role: 'toolResult', toolCallId: 'call_1', isError: false, durationMs: 500, content: [{ type: 'text', text: 'export const a = 1;' }] },
  }),
  line({
    type: 'message',
    timestamp: stamp('10:00:06.000'),
    message: { role: 'toolResult', toolCallId: 'call_2', isError: true, durationMs: 1000, content: [{ type: 'text', text: 'exit 1' }] },
  }),
  assistant('10:00:09.000', {
    responseId: 'resp_2',
    timestamp: at('10:00:06.500'),
    stopReason: 'toolUse',
    usage: usage({ input: 60, output: 12, totalTokens: 72 }),
    content: [{ type: 'toolCall', id: 'call_3', name: 'edit', arguments: { path: '/work/shop/src/a.ts' } }],
  }),
  line({
    type: 'message',
    timestamp: stamp('10:00:10.000'),
    message: { role: 'toolResult', toolCallId: 'call_3', isError: false, durationMs: 200, content: [{ type: 'text', text: 'ok' }] },
  }),
  assistant('10:00:12.000', {
    responseId: 'resp_3',
    timestamp: at('10:00:10.200'),
    stopReason: 'stop',
    usage: usage({ input: 80, output: 30, totalTokens: 110, cost: { total: 0.004, totalFromProvider: true } }),
    content: [{ type: 'text', text: 'Fixed the import.' }],
  }),
].join('\n');

describe('readPiLog', () => {
  it('reads a whole session: the reads, the failing bash, the edit, the final text and the provider cost', () => {
    const log = readPiLog(session);
    expect(log).toEqual({
      cwd: '/work/shop',
      turns: [
        {
          started: at('10:00:01.000'),
          ended: at('10:00:12.000'),
          finished: true,
          prompt: 'Fix the build',
          origin: 'human',
          report: 'Fixed the import.',
          requests: [
            {
              id: 'resp_1',
              model: 'model-a',
              started: at('10:00:02.000'),
              ended: at('10:00:03.000'),
              stopReason: 'tool_use',
              promptTokens: 150,
              cachedTokens: 40,
              outputTokens: 20,
              cost: 0.002,
            },
            {
              id: 'resp_2',
              model: 'model-a',
              started: at('10:00:06.500'),
              ended: at('10:00:09.000'),
              stopReason: 'tool_use',
              promptTokens: 60,
              cachedTokens: 0,
              outputTokens: 12,
            },
            {
              id: 'resp_3',
              model: 'model-a',
              started: at('10:00:10.200'),
              ended: at('10:00:12.000'),
              stopReason: 'stop',
              promptTokens: 80,
              cachedTokens: 0,
              outputTokens: 30,
              cost: 0.004,
              text: 'Fixed the import.',
            },
          ],
          tools: [
            {
              id: 'call_1',
              name: 'read',
              input: { path: '/work/shop/src/a.ts' },
              started: at('10:00:03.500'),
              ended: at('10:00:04.000'),
              done: true,
              failed: false,
              output: 'export const a = 1;',
            },
            {
              id: 'call_2',
              name: 'bash',
              input: { command: 'npm test' },
              started: at('10:00:05.000'),
              ended: at('10:00:06.000'),
              done: true,
              failed: true,
              output: 'exit 1',
            },
            {
              id: 'call_3',
              name: 'edit',
              input: { path: '/work/shop/src/a.ts' },
              started: at('10:00:09.800'),
              ended: at('10:00:10.000'),
              done: true,
              failed: false,
              output: 'ok',
            },
          ],
        },
      ],
    });
  });

  it('leaves the cost undefined when the provider did not report it', () => {
    const log = readPiLog([
      user('10:00:01.000', 'Hi'),
      assistant('10:00:02.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:01.500'),
        stopReason: 'stop',
        usage: usage({ input: 10, output: 2, totalTokens: 12, cost: { total: 0.9, totalFromProvider: false } }),
        content: [{ type: 'text', text: 'Hello.' }],
      }),
    ].join('\n'));
    expect(log.turns[0].requests[0].cost).toBeUndefined();
    expect(log.turns[0].requests[0].promptTokens).toBe(10);
  });

  it('marks an aborted turn with zero usage as stopped, with no tokens counted', () => {
    const log = readPiLog([
      user('10:00:01.000', 'Stop'),
      assistant('10:00:02.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:01.000'),
        stopReason: 'aborted',
        usage: usage({}),
        content: [],
      }),
    ].join('\n'));
    expect(log.turns[0]).toMatchObject({ finished: false, stopped: true, report: undefined });
    expect(log.turns[0].requests[0]).toEqual({
      id: 'resp_1',
      model: 'model-a',
      started: at('10:00:01.000'),
      ended: at('10:00:02.000'),
      stopReason: 'aborted',
      failed: true,
      promptTokens: undefined,
      cachedTokens: undefined,
      outputTokens: undefined,
      cost: undefined,
    });
  });

  it('maps a length stop to max_tokens and keeps a call without a result open', () => {
    const log = readPiLog([
      user('10:00:01.000', 'Long'),
      assistant('10:00:05.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:01.500'),
        stopReason: 'length',
        usage: usage({ input: 5, output: 9, totalTokens: 14 }),
        content: [{ type: 'toolCall', id: 'call_1', name: 'bash', arguments: { command: 'sleep 9' } }],
      }),
    ].join('\n'));
    expect(log.turns[0]).toMatchObject({ finished: true, report: undefined });
    expect(log.turns[0].requests[0].stopReason).toBe('max_tokens');
    expect(log.turns[0].tools).toEqual([
      {
        id: 'call_1',
        name: 'bash',
        input: { command: 'sleep 9' },
        started: at('10:00:05.000'),
        ended: at('10:00:05.000'),
        done: false,
        failed: false,
        output: undefined,
      },
    ]);
  });

  it('skips unknown and broken lines, and joins two user messages in a row into one turn', () => {
    const log = readPiLog([
      line({ type: 'session', cwd: '/work/shop' }),
      line({ type: 'message', timestamp: stamp('10:00:01.000'), message: { role: 'system', content: 'rules' } }),
      '{"type":"message","timestamp":',
      user('10:00:02.000', [{ type: 'text', text: 'First part' }]),
      user('10:00:03.000', 'Second part'),
      assistant('10:00:04.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:03.100'),
        stopReason: 'stop',
        usage: usage({ input: 1, output: 1, totalTokens: 2 }),
        content: [{ type: 'text', text: 'Done.' }],
      }),
    ].join('\n'));
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0]).toMatchObject({ prompt: 'First part\n\nSecond part', report: 'Done.' });
  });

  it('takes the id of the session and the title of its last named session_info', () => {
    const log = readPiLog([
      line({ type: 'session', id: 'pi-1', cwd: '/work/shop' }),
      line({ type: 'session_info', name: 'First name' }),
      line({ type: 'session_info', name: 'Second name' }),
      user('10:00:01.000', 'Hi'),
    ].join('\n'));
    expect(log).toMatchObject({ id: 'pi-1', title: 'Second name' });
  });

  it('skips the messages whose id the parent already has, which a fork copies', () => {
    const text = [
      line({ type: 'session', id: 'fork-1', cwd: '/work/shop' }),
      line({ type: 'message', id: 'm-copied', timestamp: stamp('10:00:01.000'), message: { role: 'user', content: 'Copied' } }),
      line({ type: 'message', id: 'm-own', timestamp: stamp('10:00:02.000'), message: { role: 'user', content: 'Own' } }),
    ].join('\n');
    expect(readPiLog(text).turns[0].prompt).toBe('Copied\n\nOwn');
    const log = readPiLog(text, new Set(['m-copied']));
    expect(log.turns).toHaveLength(1);
    expect(log.turns[0]).toMatchObject({ prompt: 'Own', started: at('10:00:02.000') });
  });

  it('marks a turn whose last request errored with zero usage as stopped, not finished, with no tokens counted', () => {
    const log = readPiLog([
      user('10:00:01.000', 'Build it'),
      assistant('10:00:02.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:01.000'),
        stopReason: 'error',
        usage: usage({}),
        content: [],
      }),
    ].join('\n'));
    expect(log.turns[0]).toMatchObject({ finished: false, stopped: true, report: undefined });
    expect(log.turns[0].requests[0]).toMatchObject({ stopReason: 'error', failed: true });
    expect(log.turns[0].requests[0].promptTokens).toBeUndefined();
    expect(log.turns[0].requests[0].cachedTokens).toBeUndefined();
    expect(log.turns[0].requests[0].outputTokens).toBeUndefined();
  });

  it('gives a reused call id in a later turn its own result, not the result of the earlier call', () => {
    const log = readPiLog([
      user('10:00:01.000', 'First'),
      assistant('10:00:02.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:01.500'),
        stopReason: 'toolUse',
        usage: usage({}),
        content: [{ type: 'toolCall', id: 'call_x', name: 'bash', arguments: { command: 'one' } }],
      }),
      line({
        type: 'message',
        timestamp: stamp('10:00:03.000'),
        message: { role: 'toolResult', toolCallId: 'call_x', isError: true, durationMs: 500, content: [{ type: 'text', text: 'boom' }] },
      }),
      assistant('10:00:04.000', {
        responseId: 'resp_2',
        timestamp: at('10:00:03.500'),
        stopReason: 'stop',
        usage: usage({}),
        content: [],
      }),
      user('10:00:10.000', 'Second'),
      assistant('10:00:11.000', {
        responseId: 'resp_3',
        timestamp: at('10:00:10.500'),
        stopReason: 'toolUse',
        usage: usage({}),
        content: [{ type: 'toolCall', id: 'call_x', name: 'bash', arguments: { command: 'two' } }],
      }),
      line({
        type: 'message',
        timestamp: stamp('10:00:12.000'),
        message: { role: 'toolResult', toolCallId: 'call_x', isError: false, durationMs: 200, content: [{ type: 'text', text: 'ok' }] },
      }),
    ].join('\n'));
    expect(log.turns[0].tools).toMatchObject([{ id: 'call_x', done: true, failed: true, output: 'boom', ended: at('10:00:03.000') }]);
    expect(log.turns[1].tools).toMatchObject([{ id: 'call_x', done: true, failed: false, output: 'ok', ended: at('10:00:12.000') }]);
  });

  it('leaves the second of two calls with one id open when only the first has a result', () => {
    const log = readPiLog([
      user('10:00:01.000', 'Twice'),
      assistant('10:00:02.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:01.500'),
        stopReason: 'toolUse',
        usage: usage({}),
        content: [{ type: 'toolCall', id: 'call_y', name: 'read', arguments: { path: 'a' } }],
      }),
      line({
        type: 'message',
        timestamp: stamp('10:00:03.000'),
        message: { role: 'toolResult', toolCallId: 'call_y', isError: false, durationMs: 100, content: [{ type: 'text', text: 'alpha' }] },
      }),
      assistant('10:00:04.000', {
        responseId: 'resp_2',
        timestamp: at('10:00:03.500'),
        stopReason: 'toolUse',
        usage: usage({}),
        content: [{ type: 'toolCall', id: 'call_y', name: 'read', arguments: { path: 'b' } }],
      }),
    ].join('\n'));
    expect(log.turns[0].tools).toMatchObject([
      { input: { path: 'a' }, done: true, output: 'alpha' },
      { input: { path: 'b' }, done: false, output: undefined },
    ]);
  });

  it('ignores a result whose call is not in the log', () => {
    const log = readPiLog([
      user('10:00:01.000', 'Orphan'),
      line({
        type: 'message',
        timestamp: stamp('10:00:02.000'),
        message: { role: 'toolResult', toolCallId: 'call_ghost', isError: false, durationMs: 100, content: [{ type: 'text', text: 'lost' }] },
      }),
      assistant('10:00:03.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:02.500'),
        stopReason: 'stop',
        usage: usage({}),
        content: [{ type: 'text', text: 'Nothing.' }],
      }),
    ].join('\n'));
    expect(log.turns[0].tools).toEqual([]);
    expect(log.turns[0].report).toBe('Nothing.');
  });

  it('keeps a turn finished when a request after an errored one stops well, and the errored request stays failed', () => {
    const log = readPiLog([
      user('10:00:01.000', 'Retry'),
      assistant('10:00:02.000', {
        responseId: 'resp_1',
        timestamp: at('10:00:01.000'),
        stopReason: 'error',
        usage: usage({}),
        content: [],
      }),
      assistant('10:00:04.000', {
        responseId: 'resp_2',
        timestamp: at('10:00:02.500'),
        stopReason: 'stop',
        usage: usage({ input: 5, output: 3, totalTokens: 8 }),
        content: [{ type: 'text', text: 'Retried.' }],
      }),
    ].join('\n'));
    expect(log.turns[0]).toMatchObject({ finished: true, report: 'Retried.' });
    expect(log.turns[0].stopped).toBeUndefined();
    expect(log.turns[0].requests[0]).toMatchObject({ id: 'resp_1', stopReason: 'error', failed: true });
    expect(log.turns[0].requests[1]).toMatchObject({ id: 'resp_2', stopReason: 'stop' });
    expect(log.turns[0].requests[1].failed).toBeUndefined();
  });
});
