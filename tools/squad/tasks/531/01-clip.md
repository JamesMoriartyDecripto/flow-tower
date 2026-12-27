# 531 01: the arithmetic of what is replayed

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/replay.ts, src/app/trace/view.ts, src/app/trace/selectors.ts (axisOf), tests/trace-replay.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): opening an event and pressing Replay must play that event and stop at its end; several events must play one after the other, without the time between. This step is the pure part.

1. New src/app/trace/clip.ts. `type Span = [number, number]`. `spansOf(job, ids)`: the stretches of the axis (axisOf(job).x) covered by those events, sorted, merged where they touch or overlap; a stretch shorter than 0.001 is widened to 0.001 and kept inside 0..1; an unknown id is skipped; no event gives [].
2. `spansIn(spans, range)`: the spans cut to the range, the empty ones dropped.
3. `replayMs(count)`: how long a replay of `count` events lasts at speed 1: REPLAY_MS for 0 (the whole range), else 3 s for each event, at least 6 s and at most REPLAY_MS.
4. replay.ts: `headAfter(head, spans, elapsedMs, speed, { ms = REPLAY_MS, from }: { ms?: number; from?: number } = {})`. The head moves through the spans only: `elapsedMs * speed / ms` of their total length, jumping from the end of one to the start of the next, never past the end of the last. It starts from `head` when a span holds it (start included, end excluded), else from `from` when a span holds it, else from the start of the first span. Its caller useReplay passes `[range]` for now, so nothing changes on screen.
5. `lineAt(head, spans, from)`: where the line stands at rest: head when it is under 1, else `from` when it is set, else the start of the first span.
6. Tests in tests/trace-clip.test.ts and tests/trace-replay.test.ts: one event, two apart, two that overlap, one with no length, the last of the job; headAfter in one span, across a jump, at the end, starting over after the end, with `from` inside and outside; lineAt in its three cases; replayMs at 0, 1, 5 and 100.

Files: src/app/trace/clip.ts+, src/app/trace/replay.ts, src/app/trace/useReplay.ts, tests/trace-clip.test.ts+, tests/trace-replay.test.ts
