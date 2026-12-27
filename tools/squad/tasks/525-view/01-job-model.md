# 525-view 01: the recorded rows become one job

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read the SCHEMA and the `events` method in tools/squad/trace-store.mjs, the `trace.event` calls in tools/squad/run.mjs, and the phase rules at lines 38-46 of prototypes/run-trace/collect.mjs (behaviour to keep, not style).
Verify: `run typecheck`, `run test` on tests/trace-job.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): the viewer needs one neutral shape for a job, whatever system recorded it. Everything after this step reads only these types.

1. New src/core/trace.ts, types only, all exported:
   - `TraceText { hash: string; size: number }`: a long text by reference; its body is asked for later.
   - `TraceStep { kind: 'call' | 'tool'; name: string; target?: string; failed: boolean; start: number; end: number; tone: 'read' | 'edit' | 'check'; cost?: number; input?: TraceText; output?: TraceText }`
   - `TraceFinding { id: string; severity: 'high' | 'medium' | 'low'; file?: string; what: string; why?: string; fix?: string; outcome?: 'fixed' | 'dropped' | 'postponed'; reason?: string; commit?: string; laterEvent?: string }`
   - `TraceRun { agent: string; model?: string; node?: string; parentId?: string; outcome?: string; cost?: number; inputTokens?: number; cachedTokens?: number; outputTokens?: number; inputs: { name: string; text: TraceText }[]; steps: TraceStep[]; files: string[]; verdict?: 'approve' | 'changes'; findings: TraceFinding[]; report?: TraceText }`
   - `TraceEvent { id: string; phase: number; who: 'person' | 'script' | 'model'; kind: string; title: string; start: number; end: number; failed: boolean; step?: string; commit?: string; text?: TraceText; note?: string; run?: TraceRun }`
   - `TracePhase { name: string; kind: 'plan' | 'work' | 'review'; events: TraceEvent[] }`
   - `TraceJob { id: string; source: string; project?: string; job?: string; title?: string; url?: string; phases: TracePhase[] }`
   - `TraceRunRow` and `TraceEventRow`: the columns of the runs and events tables in camelCase, null where the column can be null; an event row has `data` already parsed (unknown), and `input` and `output` as TraceText or null.
2. New src/core/trace-job.ts exports `buildJob(key: { source: string; project: string | null; job: string | null }, runs: TraceRunRow[], events: TraceEventRow[]): TraceJob`. Pure, no I/O, never throws on odd `data`: a field of the wrong type is left out.
   - One event per run (who model, kind run, title: the agent, then `: ` and the run's phase column when it has one, failed when outcome is set and not 'finish'; a run with no end ends at its last event's end). Its input, call, tool, finding and report rows fill `run`. Tone: edit for a tool named edit_file, write_file or delete_file; check for run; read otherwise. `files`: the distinct targets of edit tools that did not fail.
   - `verdict` comes from the report row's data.verdict. Severity: high when the text has crit or high, medium when it has med, else low, any case.
   - A decision row sets outcome, reason and commit on the finding its name gives (the latest wins), and is also an event of its own, who person. check, commit and gate rows are events, who script, failed when status is error. A row with an unknown kind and no run is an event, who script. A row whose run is missing is skipped.
   - `laterEvent`: the first run that starts at or after the end of the finding's own run and edited the same file. Same file: equal once a trailing `:line` is cut, or one path ends with `/` and the other.
   - Phases, over events sorted by start then id: a run is review work when it has a verdict or findings, or its agent is reviewer, security, verifier or tester; plan work when its agent is triage, architect or researcher and no other work came before; a run of any other agent, a check or a commit is work. gate, decision and unknown events stay in the phase that is open. Names: Plan, Build, then Review 1, Fix 1, Review 2, Fix 2 and so on; work before any review is Build. No empty phase. `phase` is the index.
   - `id` is `project #job` with what is known, else the source. `title`: the name of the first commit event without `, step … (#n)` at the end.
3. tools/squad/run.mjs: the one-request path records its findings but no report event, so a reviewer's verdict is lost. Both paths record the report through one function, with `data: { verdict }` when the role needs a verdict. In tests/squad-trace-run.test.ts append one case: a one-request reviewer run has a report event with its text and data.verdict approve; an existing expected list that lacks the new report may gain it.
4. tests/trace-job.test.ts: each rule above with small hand-written rows, among them a decision that arrives twice, a run with no end, two reviews in a row in one phase, `data` that is a string, no rows at all (zero phases).

Files: src/core/trace.ts+, src/core/trace-job.ts+, tests/trace-job.test.ts+, tools/squad/run.mjs, tests/squad-trace-run.test.ts
