# 588-5 03: no guard that can never act

Rules: English only; edit only the file named in `Files:`; TypeScript strict; no change of behaviour; every test stays as it is and passes.
Read src/app/trace/judge.ts (`laterSetback`, `judge`).
Reuse: `editsAfter` in the same file.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.

Why (#588 review): the steps of a run end no later than the run, so `editsAfter(events, x.end)` never gives `x` itself; and after the return for the `changes` verdicts, every verdict left is an approval.

1. `laterSetback`: `const edited = editsAfter(events, anchor.end);` without the filter.
2. `judge`: `const editedAfter = latest ? editsAfter(events, latest.end) : [];` without `approved &&` and without the filter.

Files: src/app/trace/judge.ts
