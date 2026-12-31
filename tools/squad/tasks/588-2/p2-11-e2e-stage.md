# 588 p2-11: the invented job of the browser tests says its stages

Rules: English only; edit only the file named below; TypeScript strict; no comment; change no expected value of a test.
Read e2e/trace-data.ts (where it calls `buildJob`), src/core/trace-job.ts (`buildJob`, its fourth argument `stageOf`), e2e/trace.spec.ts lines 285-335.
Reuse: the `stageOf` argument of `buildJob`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the phases no longer come from the names of the agents. The invented job has an `architect`, which was a Plan by its name and is now part of Build. Its Plan phase holds only an instant event, has no width, and two tests cannot click it.

1. e2e/trace-data.ts:81: the run of the `architect` gets the node `plan.architect`; the `developer` keeps `node ?? null`, the others stay null.
2. e2e/trace-data.ts:139: `buildJob` gets a `stageOf` that gives `plan` for the node `plan.architect` and undefined for any other. The reviewer's run is a review by its findings already.

Files: e2e/trace-data.ts
