# 525-view 17a: jobs opened from a file

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/core/trace-file.ts, src/app/trace/{store,texts}.ts, src/app/trace/{Spaces,TimeBar,Details,RawText}.tsx.
Verify: `run typecheck`, `run test` on tests/trace-share.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. The store gains `opened`: jobs from files, kept in memory until the page closes, listed under "Opened files" in the job select, with "From Ada, saved 26 Dec" in the panel and a button to remove it. Opening the same file twice keeps one. An opened job never asks this server for a text: a text that is not in the file says "Left out when this timeline was saved."
2. The tabs also show when nothing is recorded but a file is open, in the static demo too. Tests for the store part: open, twice, remove, the texts of an opened job.

Files: src/app/trace/opened.ts+, src/app/trace/store.ts (optional), src/app/trace/texts.ts (optional), src/app/trace/Spaces.tsx (optional), src/app/trace/TimeBar.tsx (optional), src/app/trace/Details.tsx (optional), src/app/trace/RawText.tsx (optional), tests/trace-share.test.ts+
