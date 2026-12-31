# 588 02: read the log of a Claude Code session as turns

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; invented names in the tests.
Read src/core/claudeCode.ts (style, small helpers), src/core/trace-run.ts lines 1-10 (`isObject`, `str`).
Reuse: `isObject` and `str` exported by src/core/trace-run.ts. Nothing found for reading this log.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): Claude Code keeps a log of each session as JSON lines, and one more for each subagent, in the same form. This step turns the text of one log into turns. Pure function: no file read. The format is not documented and can change, so an unknown or incomplete line is skipped, never an error.

The lines that count (every line has other fields too, to ignore; times are ISO texts in `timestamp`):

    {"type":"ai-title","aiTitle":"Fix the cart"}
    {"type":"user","timestamp":"2030-01-01T10:00:00.000Z","cwd":"/work/shop","origin":{"kind":"human"},"message":{"role":"user","content":"Fix the cart"}}
    {"type":"user","isMeta":true,"timestamp":"…","message":{"role":"user","content":[{"type":"text","text":"text added by the program"}]}}
    {"type":"assistant","timestamp":"2030-01-01T10:00:05.000Z","message":{"id":"msg_1","model":"model-a","stop_reason":"tool_use","usage":{"input_tokens":2,"cache_creation_input_tokens":100,"cache_read_input_tokens":50,"output_tokens":30},"content":[{"type":"text","text":"I look at it."}]}}
    {"type":"assistant","timestamp":"2030-01-01T10:00:06.000Z","message":{"id":"msg_1", …same model, stop_reason and usage…,"content":[{"type":"tool_use","id":"t1","name":"Read","input":{"file_path":"src/cart.ts"}}]}}
    {"type":"user","timestamp":"2030-01-01T10:00:08.000Z","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"t1","content":"export const total = 1;","is_error":false}]},"toolUseResult":{"agentId":"a1b2"}}

1. New file src/core/claude-log.ts with `export function readClaudeLog(text: string): ClaudeLog`, and the exported types:
   - `ClaudeLog { title?: string; cwd?: string; turns: ClaudeTurn[] }`: `title` is the last `aiTitle`, `cwd` the first one found.
   - `ClaudeTurn { started: number; ended: number; finished: boolean; prompt: string; origin: string; requests: ClaudeRequest[]; tools: ClaudeTool[]; report?: string }`
   - `ClaudeRequest { id: string; model?: string; started: number; ended: number; stopReason?: string; promptTokens: number; cachedTokens: number; outputTokens: number; text?: string }`
   - `ClaudeTool { id: string; name: string; input: unknown; started: number; ended: number; done: boolean; failed: boolean; output?: string; agentId?: string }`
2. How the lines become turns, in the order of the file:
   - **A prompt line** is a `user` line whose content is a text, or a list with `text` parts and no `tool_result`, and that either has an `origin.kind`, or has neither `isMeta: true` nor `isCompactSummary: true`. It opens a turn. `prompt` is its text (the text parts joined with a newline), `origin` its `origin.kind`, else `human`.
   - Assistant lines and results before the first prompt line are ignored.
   - **Requests**: one for each different `message.id` in the turn, however many lines it takes. `started` is the time of the last `user` line of the turn before its first line; `ended`, `stopReason` and the tokens come from its last line. `promptTokens` = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`; `cachedTokens` = `cache_read_input_tokens`; a missing number counts 0. `text`: its text parts joined with a newline, undefined with none. `thinking` parts are never kept.
   - **Tools**: one for each `tool_use` part. The result is matched by id in the whole log, since a result can come after a later prompt: `ended` its time, `done` true, `failed` is `is_error === true`, `agentId` the `toolUseResult.agentId` of that line. `output`: the result as text; in a list the `text` parts, any other part as `[<type>]`, joined with a newline: the data of an image is never kept. Without a result: `ended` = `started`, `done` false, `failed` false.
   - `ended` of the turn: the latest time among its lines, its requests and its tools. `finished`: its last request has a stop reason other than `tool_use`. `report`: the text of that request when the turn is finished.
   - A line that is not valid JSON, has no valid time where one is needed, or has another shape is skipped.
3. New file tests/claude-log.test.ts, logs built by small helpers, exact expected values. Cases: the example above (title, cwd, one turn, not finished, one request with prompt 152 and output 30 counted once, one tool done); the same followed by a last answer with stop reason `end_turn` (finished, report); a second prompt opens a second turn; a prompt with `isMeta` and `origin.kind` `peer` opens a turn with that origin; a program text (`isMeta`, no origin) and a compact summary open none; a failed tool; a tool without a result; a result after a later prompt closes the tool of the first turn; a result with an image part (its data is nowhere in `JSON.stringify` of the answer); a thinking text is nowhere in it; a cut last line; an empty text gives `{ turns: [] }`.

Files: src/core/claude-log.ts+, tests/claude-log.test.ts+
