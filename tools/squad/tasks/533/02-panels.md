# 533 02: gestures use it, and the panels follow after

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/store.ts (moveRange, rangeAsked, settled), src/app/trace/TimeBar.tsx lines 28-75, src/app/trace/Lanes.tsx lines 82-102, and in src/app/trace/{BarControls,Details,Analysis}.tsx the lines that use `range`; src/app/trace/keys.ts lines 44-90. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#533): the store can now move the range once per frame; the wheel and the drags must use it, and the slow panels must wait for the end of the gesture.

1. Lanes.tsx, onWheel: `wheelRange(e, rangeAsked(), …)` and `moveRange(...next)`, so ten events in one frame add up.
2. TimeBar.tsx, onMove of the grips and of the window: moveRange in place of setRange. The arrow keys keep setRange.
3. BarControls.tsx, Details.tsx and Analysis.tsx read `settled` in place of `range`, everywhere they use it. Lanes and the Overview of TimeBar.tsx keep the live `range`.
4. Any setState in keys.ts or elsewhere in these files that writes `range` by hand also writes `settled`, or uses a setter: find them with grep `range:` in src/app/trace/keys.ts.
5. BarControls.tsx: when the open file belongs to another tower, `jobValue` is `opened:<n>` but no option has it, since `groups.imported` leaves it out. The disabled first option with jobLabel(job) shows whenever no rendered option carries jobValue, and holds that value. Put the choice in a pure function `selectValue` in scope.ts or words.ts and test it: a job of the list, an imported file of this tower, a file of another tower.
6. Test in tests/trace-follow.test.ts: ten wheel steps computed with wheelRange from rangeAsked() in one frame move the range ten steps; Esc from a phase resets both range and settled.

Files: src/app/trace/scope.ts (optional), src/app/trace/words.ts (optional), tests/trace-screen.test.ts, src/app/trace/Lanes.tsx, src/app/trace/TimeBar.tsx, src/app/trace/BarControls.tsx, src/app/trace/Details.tsx, src/app/trace/Analysis.tsx, src/app/trace/keys.ts, tests/trace-follow.test.ts
