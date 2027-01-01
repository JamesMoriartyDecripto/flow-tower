# 588-4 03: read a Pi session

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an export; invented names and texts in the tests, never a real path, project or person.
Read src/core/session-log.ts, src/core/codex-log.ts, src/core/claude-log.ts, tests/codex-log.test.ts.
Reuse: `SessionLog`, `parseLines`, `timeOf`, `isObject`, `str`; the text and output helpers of claude-log.ts (`textsOf`, `outputOf`, `partsOf`, `count`): move the ones you need to session-log.ts, exported, never copy them.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the Pi coding agent keeps each session in a JSON lines file (`~/.pi/agent/sessions/<project folder>/<time>_<id>.jsonl`, session version 3).

The lines: `{ "type": "session", "cwd" }`; `{ "type": "message", "timestamp": ISO text, "message": { … } }`; others, skipped. `message.role`:
- `user`: `content` a text or `[{ type: "text", text }]`; opens a turn;
- `assistant`: `content` parts `text` (`text`), `thinking` (skipped), `toolCall` (`id`, `name`, `arguments`); `model`; `responseId`; `stopReason` (`toolUse`, `stop`, `length`, `error`, `aborted`); `errorMessage`; `timestamp` (milliseconds, the **start** of the request; the line's own `timestamp` is its end); `usage: { input, output, cacheRead, cacheWrite, totalTokens, cost: { total, totalFromProvider } }`. `input` does not include the cached ones;
- `toolResult`: `toolCallId`, `content` parts, `isError`, `durationMs`, and the line's `timestamp` as its end;
- `system`: skipped.

1. New file src/core/pi-log.ts, `readPiLog(text: string): SessionLog`.
   - Turns as in claude-log.ts: a user message opens one; another before any request joins its text to the prompt. `origin: 'human'`.
   - A request for each assistant message: `id` the `responseId`, else the line's `id`; `promptTokens` = input + cacheRead + cacheWrite, `cachedTokens` = cacheRead, `outputTokens` = output; with `totalTokens` 0 or missing the three are undefined, because nothing was counted. `cost` = `cost.total` only when `totalFromProvider` is true: otherwise it is Pi's own estimate, and it stays undefined. `stopReason`: `toolUse` becomes `tool_use`, `length` becomes `max_tokens` (the words session-job.ts reads), the others stay.
   - A tool for each `toolCall`, closed by its `toolResult`: `started` = end − `durationMs` when it is a number, else the time of the call; without a result `done: false`.
   - `finished` when the last request stopped with anything but `toolUse`, `error` or `aborted`, and `report` is its text; `stopped: true` when it is `error` or `aborted`.
2. src/core/session-job.ts: `edit` and `write` (Pi's tools, lower case) join `EDIT_TOOLS`.
3. New file tests/pi-log.test.ts: a whole session with exact `toEqual` (a read, a failing bash, an edit, the final text, provider cost); a cost without `totalFromProvider` is undefined; an aborted turn with zero usage has undefined tokens and `stopped`; a call without a result; unknown and broken lines skipped; two user messages in a row are one turn.

Files: src/core/pi-log.ts+, src/core/session-log.ts, src/core/claude-log.ts, src/core/codex-log.ts (optional), src/core/session-job.ts, tests/pi-log.test.ts+
