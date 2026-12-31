# 588 p2-08: record rows refuses the options it does not use

Rules: English only; edit only the files named below; TypeScript strict; plain functions; no comment; append to the existing test files; invented names in the tests.
Read src/cli/record.ts (`commandOf`), tests/record-cli.test.ts.
Reuse: the usage with exit 2 that `commandOf` already gives by returning undefined.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): `record rows runs.json --delivered "done"` records the rows, drops the outcome and exits 0. The person believes that the end is recorded.

1. src/cli/record.ts: `rows` with `--tower`, `--delivered` or `--failed` returns undefined: the usage, exit 2, nothing written.
2. Append one case for each of the three options.

Files: src/cli/record.ts, tests/record-cli.test.ts
