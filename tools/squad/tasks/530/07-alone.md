# 530 07: what the trial in the browser found

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/store.ts lines 85-185, src/app/trace/EmptyTrace.tsx, src/app/trace/EventDetails.tsx lines 50-78, src/app/trace/Share.tsx lines 110-215, e2e/trace.spec.ts lines 1-25 and 100-190, tests/trace-store.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish. You cannot run Playwright.
Skills: tests

Why (#530): a file whose tower is not here stays in Trace after the person has gone back to the tower on screen, so Trace again shows a job that is not of that tower. And two browser cases use a tower that does not exist.

1. store.ts, goTo('tower'): when `alone`, the open job closes with its view (viewDefaults, job undefined, alone false). The file stays in `opened`. keys.ts sets the space by hand when Esc leaves an alone job: it calls goTo('tower') instead. setScope also sets alone to false when it closes the job.
2. EmptyTrace.tsx: the panel ends with the `Share` button of Share.tsx, so a file can be opened there and the files of other towers are within reach. In its dialog the two Save buttons are not shown when there is no job, and neither are the text about what a file holds and the name field; the title is then `Open a timeline`.
3. EventDetails.tsx: ShowInTower is absent while `alone`, even when the tower on screen has a node of the same name.
4. e2e/trace.spec.ts: the towers of the library have the ids `team-hub/team-hub.tower.yaml` (Team Hub) and `voice-commands/voice-commands.tower.yaml` (Voice Commands). Use them: `repos: { 'team-hub/team-hub.tower.yaml': 'elsewhere' }`; `openPath(['voice-commands/voice-commands.tower.yaml'])` with the heading `Nothing recorded for Voice Commands yet`; and for the saved file, mockTraces with tower `Voice Commands`, open that tower, save, open Team Hub, go to Trace, open the file from Share in the empty panel, and expect the job's heading, the time bar and `Voice Commands` in the banner. Before any page.evaluate that uses window.__flowTower, wait for it with page.waitForFunction. One helper `openTower(page, id)` holds the evaluate and the wait.
5. Tests in tests/trace-store.test.ts: leaving an alone job for the tower closes it and keeps the file; leaving a job of the tower keeps it open.

Files: src/app/trace/store.ts, src/app/trace/keys.ts, src/app/trace/EmptyTrace.tsx, src/app/trace/EventDetails.tsx, src/app/trace/Share.tsx, e2e/trace.spec.ts, tests/trace-store.test.ts, tests/trace-keys.test.ts (optional), tests/trace-open-timeline.test.ts (optional), src/app/trace/trace.css (optional)
