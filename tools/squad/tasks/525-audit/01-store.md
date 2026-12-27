# 525-audit 01: the right events for a phase, and safe loads

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read src/app/trace/{store,selectors,time,barModel,view}.ts, tests/trace-{store,selectors,time,bar}.test.ts.
Verify: `run typecheck`, `run test` on the four test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): an audit proved these on real inputs.

1. selectors.ts shownEvents: a phase's range ends where the next phase starts, and both edges are inclusive, so opening "Review 1" also counts the first event of "Fix 1" and the last of "Build". An event that starts exactly at the end of the range is out unless the end is 1; an event that ends exactly at the start of the range is out unless it also starts there. Test: three phases Build, Review 1, Fix 1 that follow each other; after showPhase(1) only the events of Review 1 are shown.
2. store.ts goTo: when a file is opened while the job list is loading, the list must not replace it. After the wait, open a job only if there is still none and no other open started (the latestOpen token). Test with a list that answers late.
3. store.ts: openEvent closes the open phase when the event belongs to another one (`event.phase`), so Next problem never opens an event that is not drawn. open, openFile and showOpened set playing false. removeOpened of the shown job goes to the space "tower" when there are no jobs and no other opened file. One test each.
4. time.ts: a job whose events all start and end at the same instant has no spans and axis() throws; it must map every time to 0 and 0 back to that instant. barModel.ts ticks: the loop walks through every hidden pause; when t falls in a gap, jump to the first step after the gap. Tests: an instant job; a 100 year pause gives its ticks with fewer than 1,000 calls of axis.x.

Files: src/app/trace/store.ts, src/app/trace/selectors.ts, src/app/trace/time.ts, src/app/trace/barModel.ts, tests/trace-store.test.ts (optional), tests/trace-selectors.test.ts (optional), tests/trace-time.test.ts (optional), tests/trace-bar.test.ts (optional)
