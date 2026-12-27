# 533 07: the title of an event that starts before the view

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change.
Read src/app/trace/Lanes.tsx lines 150-215, src/app/trace/LaneEvent.tsx, src/app/trace/barModel.ts (placed, layerStyle), tests/trace-lanes.test.ts, and in e2e/trace.spec.ts the test `a horizontal wheel slides the lanes`. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/trace-lanes.test.ts and tests/trace-bar.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish. You cannot run Playwright.
Skills: tests

Why (#533): the lanes are drawn wider than the view, so an event that starts left of the view has its title and its strip out of sight.

1. barModel.ts: `leadPx(left, width, drawn, settled, clipWidth)`: how many pixels of an event, placed as shares `left` and `width` of the drawn range, lie left of the settled range: 0 when it starts inside, never more than the event's own width in pixels.
2. Lanes.tsx passes `lead` to LaneEvent. LaneEvent uses `paddingLeft: lead + 4` when lead is over 0, and the pixels left for the strip and the title are `px - lead`.
3. Tests in tests/trace-lanes.test.ts: an event that starts inside, one that starts before the view and one that covers it all.
4. e2e: the wheel moves the lanes at the next frame, so the test reads the box with `expect.poll` until the shift is 120 within 3, before it checks isConnected.

Files: src/app/trace/barModel.ts, src/app/trace/Lanes.tsx, src/app/trace/LaneEvent.tsx, tests/trace-lanes.test.ts, e2e/trace.spec.ts
