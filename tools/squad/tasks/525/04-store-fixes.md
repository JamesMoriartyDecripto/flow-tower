# 525-04: the store holds under two writers, and one busy moment does not end the record

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; in the two test files change only the case named below and append new ones.
Read tools/squad/trace-store.mjs, tools/squad/trace.mjs, tests/squad-trace-store.test.ts, tests/squad-trace.test.ts.
Verify: `run typecheck`, then `run test` on tests/squad-trace-store.test.ts and tests/squad-trace.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): found by reading the first three steps. The reviewer and the security pass start at the same moment, so everything here runs in two processes at once.

1. trace-store.mjs `prepareFile`: `existsSync` followed by `openSync(path, 'wx')` fails with EEXIST when two processes create the file together, and one of them loses its whole record. Open with 'a' and mode 0600 whether or not the file exists, then `ownerOnly`.
2. trace-store.mjs `openStore`: set busy_timeout before journal_mode, because switching to WAL can itself meet a lock. If anything fails after the database is open, close it before the error leaves.
3. trace-store.mjs SCHEMA: `project, issue, step, role, model, node, commit_sha TEXT` gives a type to the last column only, so an issue written as a number is not found when asked as a string. Give every column its type: TEXT for project, issue, step, role, model, node, commit_sha; INTEGER for the three token columns.
4. trace-store.mjs `startRun` and `addEvent`: every string of the row is redacted, step, status and project included, not only name and data. Do it once per row with redactAll, without redacting input and output twice.
5. trace.mjs `openTrace`: a call that throws is skipped and the next ones still try. The warning is `tracing incomplete: <reason>`, once per recorder. Today one busy moment ends the record of a run that may last an hour. The case 'warns once when a call fails after close' then expects /^tracing incomplete/.
6. tests/squad-trace-store.test.ts: the case about mode 0600 reads the -wal and -shm files after close(), when SQLite has already removed them, so it proves nothing. Check the three files while the store is open and expect all three to exist.
7. New cases: an event written with issue 7 is found with issue '7'; a key given as `step` of a run is '[redacted]' when read back; two child processes that open the same new path at the same time (spawned together, each writes 50 events) both exit 0 and 100 events are read back; a recorder whose write fails once because another connection holds BEGIN IMMEDIATE warns once and stores the next event after that connection rolls back.

Files: tools/squad/trace-store.mjs, tools/squad/trace.mjs, tests/squad-trace-store.test.ts, tests/squad-trace.test.ts
