# 531 11: Esc ends the replay of a selection

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment. Every new test must fail without the change. Every file under Files must change.
Read src/app/trace/keys.ts lines 40-80, in tests/trace-replay.test.ts the tests about Esc after a replay. All you need is here: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): Esc while an event is replayed clears the selection and the replay runs on over the whole range.

1. keys.ts, `back`: each of its three steps sets playing to false and head to undefined, always; headIdle goes away.
2. tests/trace-replay.test.ts: the test that says Esc leaves the playhead alone while playing now says that Esc stops the replay and puts the line at rest.

Files: src/app/trace/keys.ts, tests/trace-replay.test.ts
