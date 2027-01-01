# 588-4 13: ids used twice, in Pi and in Hermes

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an exported symbol; invented ids and texts in the tests; change no existing expectation.
Read src/core/pi-log.ts (`addRequest`, `recordResult`, `toTurn`), src/core/hermes-log.ts (`firstOfEachUid`), tests/pi-log.test.ts, tests/hermes-log.test.ts.
Reuse: the structures already there; no new module.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): two real sessions. In one of Pi, the model gave the same id to different tool calls, an hour apart, and the first call got the result of the last: wrong text, wrong end, wrong failure. In one of Hermes, messages were written again with a new `message_uid` and the same time, and their requests were counted twice.

1. src/core/pi-log.ts: a `toolResult` closes the latest call with its id that has no result yet, among the calls read so far, in whatever turn it is; when there is none it is ignored. A call keeps its own result: no map from id to result for the whole log.
2. src/core/hermes-log.ts: beside the rows with a `message_uid` already seen, drop a `user` or `assistant` row that has the same role and exactly the same `timestamp` as one already kept. `tool` rows keep the rule they have, since several can end together.
3. Append cases. Pi: two calls with the same id in two turns, the first fails and the second works: each has its own output, end and failure; two calls with the same id where only the first has a result: the second is not done; a result with no call is ignored. Hermes: an assistant row with a new uid and the same time as one before is one request; two assistant rows at different times with the same text are two; two tool rows at the same time for two calls are both kept.

Files: src/core/pi-log.ts, src/core/hermes-log.ts, tests/pi-log.test.ts, tests/hermes-log.test.ts
