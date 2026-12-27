# 525-audit 03: an unknown cost is never zero

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read src/app/trace/{stats,words,time,costRows,chartRows}.ts, src/app/trace/{Details,Analysis,AnalysisCost}.tsx, tests/trace-{stats,words,cost}.test.ts.
Verify: `run typecheck`, `run test` on the three test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): docs/trace.md promises "unknown, never as zero", but two runs without a cost show "$0.000" in Details, Analysis and the phase lines.

1. stats.ts costOf returns `{ known: number | undefined, unknown: number }`: known is undefined when no run has a cost, and 0 only when there are no runs. One function in words.ts, costText, prints it: "unknown", "$1.234", or "at least $1.234" when some runs have no cost. Details, Analysis, phaseLine and AnalysisCost use it; no other place formats a sum of costs.
2. costRows.ts modelRows: the cached share counts only the runs that record both input and cached tokens, and is undefined when none does.
3. stats.ts remarks: no remark about objections going from 0 to 0. time.ts duration: 59.6 s prints "1 min" and 59.6 min prints "1.0 h", never "60 s" or "60 min".
4. Tests for each, with exact strings.

Files: src/app/trace/stats.ts, src/app/trace/words.ts, src/app/trace/time.ts, src/app/trace/costRows.ts, src/app/trace/Details.tsx, src/app/trace/Analysis.tsx, src/app/trace/AnalysisCost.tsx, tests/trace-stats.test.ts (optional), tests/trace-words.test.ts (optional), tests/trace-cost.test.ts (optional), tests/trace-time.test.ts (optional), src/app/trace/chartRows.ts (optional)
