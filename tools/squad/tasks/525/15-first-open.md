# 525-15: two first opens at once both get a store

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; in the test file change only the case named below.
Read tools/squad/trace-store.mjs (openStore), tests/squad-trace-store.test.ts (the case with two child processes).
Verify: `run typecheck`, then `run test` on tests/squad-trace-store.test.ts three times; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in 2 of 60 rounds with two processes opening the same new file, one failed in openStore with "database is locked" and lost its whole record. The reviewer and the security pass start together, so this is the normal case on a first run. SQLite can answer SQLITE_BUSY at once, without waiting busy_timeout, while another connection switches the file to WAL.

1. openStore: when opening and preparing the database (pragmas, schema, prune) fails with SQLite's busy code (`errcode` 5 on the error node:sqlite throws; check it, not the message), close that connection, wait 25 ms and try again, for at most 1 second in all; then the error leaves as today. Any other error leaves at once. The steps after a successful open stay as they are, and the attempt is one function called from a loop. One comment may name the SQLite behaviour, since we cannot change it.
2. tests/squad-trace-store.test.ts: the two-process case runs 15 rounds, each on a new path, and every child must exit 0, with 10 events per child and 20 read back per round. Give it an explicit timeout of 60 s. New case: with another connection holding BEGIN EXCLUSIVE for longer than the limit, openStore rejects with a locked error in under 3 seconds.

Files: tools/squad/trace-store.mjs, tests/squad-trace-store.test.ts
