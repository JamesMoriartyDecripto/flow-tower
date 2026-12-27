# 525-audit 04: a replay that does not redraw everything

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read src/app/trace/{Lanes,BarControls,TimeBar,Details,Analysis,TimeTower,TraceSpace}.tsx, src/app/trace/{selectors,replay,store}.ts.
Verify: `run typecheck`, `run test` on tests/trace-replay.test.ts and tests/trace-tabs.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): measured in the browser: with 1,000 events a replay runs at 14 frames a second in Trace and 4 in Analysis, because every component reads the whole store and is drawn again at each move of the playhead.

1. useReplay moves out of BarControls to its own file useReplay.ts, called by TraceSpace, so a replay also runs when the time bar is shrunk.
2. A new Playhead.tsx draws the line of Lanes and is the only component there that reads `head`; it gets the width and the offset as props.
3. Lanes, BarControls, Overview, TimeBar, Details, Analysis and Spaces read only the fields they use, with `useShallow` from zustand/react/shallow; none of them reads `head` (BarControls reads `s.head === 1`). Lanes passes one constant empty set to shownEvents, and shownEvents keeps its last two results, so Lanes and Details do not evict each other.
4. TimeTower.tsx: the `scale` arrays given to Marks are constants outside the component, so its useMemo holds.

Files: src/app/trace/useReplay.ts+, src/app/trace/Playhead.tsx+, src/app/trace/Lanes.tsx, src/app/trace/BarControls.tsx, src/app/trace/TimeBar.tsx, src/app/trace/Details.tsx, src/app/trace/Analysis.tsx, src/app/trace/TimeTower.tsx, src/app/trace/TraceSpace.tsx, src/app/trace/Spaces.tsx, src/app/trace/selectors.ts, tests/trace-replay.test.ts (optional), tests/trace-selectors.test.ts (optional)
