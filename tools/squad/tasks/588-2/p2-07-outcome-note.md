# 588 p2-07: the note under a recorded outcome says where it comes from

Rules: English only; edit only the files named below; TypeScript strict; plain functions; no comment; append to the existing test files; invented names in the tests.
Read src/app/trace/board/headline.ts (`headline`, the `note`), tests/trace-board-improve.test.ts (the cases of `headline`).
Reuse: `verdict.proof`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): a job that recorded its own outcome, with no check and no review, reads "This is what the checks and the reviews say." That is not true. Seen in the browser.

1. src/app/trace/board/headline.ts: when `verdict.proof` is `outcome`, the note is `This is what the job says about itself. Nobody's own trial of the result is recorded.` The other answers keep the present note.
2. Append a case for each of the two notes.

Files: src/app/trace/board/headline.ts, tests/trace-board-improve.test.ts
