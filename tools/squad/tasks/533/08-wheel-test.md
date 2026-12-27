# 533 08: what the wheel test measures

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change: do not finish before both points are done.
Read e2e/trace.spec.ts lines 50-75, src/app/trace/store.ts lines 95-125 and 280-292. All you need is here: do not search further.
Verify: `run typecheck`, `run test` on tests/trace-store.test.ts; `finish` with a `Known gaps:` line. steps.sh runs the full check after finish. You cannot run Playwright.
Skills: tests

Why (#533): a sideways wheel of 120 moves the view by 120/800 of its width, not by 120 px, so the test waits for a distance that never comes.

1. e2e/trace.spec.ts, the test `a horizontal wheel slides the lanes`: read the width of the first `.clip` before the wheel; the button must end `0.15 * width` to the LEFT of where it was, within 3 px.
2. store.ts: remove the comment above `let gesture` and the one above `useTrace.subscribe`; the condition of the subscriber becomes a plain function `endsGesture(state, prev, gesture)`.

Files: e2e/trace.spec.ts, src/app/trace/store.ts
