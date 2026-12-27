# 532 17: a press that ends elsewhere, a finger on the strip, and the open call

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment; never change e2e/trace-data.ts. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/trace/TimeBar.tsx lines 1-120, src/app/trace/bar.css lines 60-116, src/app/voice/trace-act-tools.ts lines 215-244, tests/voice-trace-tools.test.ts lines 50-110, e2e/trace.spec.ts lines 306-350. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and tests/voice-trace-tools.test.ts; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#532): review findings on step 16, and one wrong browser test.

1. TimeBar.tsx: a press on the strip released outside it, before it moved, leaves the drag armed: the window then follows the mouse with no button down. onMove ends the drag when `e.buttons` is 0. A window drag starts after 4 pixels, not a share of the width, so a click with a small tremor still opens the phase; a grip keeps its present threshold.
2. bar.css: `.overview-track` gets `touch-action: none`, which `.win` had.
3. trace-act-tools.ts, traceText: the open call is used also when the event is named by number and is the open one. An explicit `tool` still wins. Add the test.
4. e2e/trace.spec.ts, `a phase opens on click`: the label has three lines, name, clock, runs: check the first and the third. After the drag, check that the details still show the heading of the same phase, not only that some phase is open. Add: press on the strip, release outside it without moving along it, then move back over it: the visible range has not moved.

Files: src/app/trace/TimeBar.tsx, src/app/trace/bar.css, src/app/voice/trace-act-tools.ts, tests/voice-trace-tools.test.ts, e2e/trace.spec.ts
