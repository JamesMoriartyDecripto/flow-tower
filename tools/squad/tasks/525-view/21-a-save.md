# 525-view 21a: saving a large job

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Share.tsx,texts.ts,opened.ts}, src/core/trace-file.ts, tests/trace-file.test.ts, tests/trace-text.test.ts, the rules of .settings and .overlay in src/app/styles.css.
Verify: `run typecheck`, `run test` on tests/trace-file.test.ts, tests/trace-text.test.ts and tests/trace-share.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): saving a job with some thousand texts fails in the browser with ERR_INSUFFICIENT_RESOURCES, because every text is asked for at once, also those that "Save without prompts" leaves out.

1. trace-file.ts exports `textHashes(job: TraceJob, full: boolean): string[]`, the texts the file will hold, and packJob uses it too; hashesIn in Share.tsx goes away. texts.ts exports `textsOf(hashes: string[]): Promise<Record<string, string>>`, which asks for at most 6 at a time and leaves out the ones that are gone. Tests: never more than 6 requests open for 50 hashes; the hashes without prompts are fewer than those of the full job; a refused request rejects.
2. The dialog shows "Saving…" on the pressed button and disables both while it works, closes when the file is saved, and shows a problem as a line with role "alert" in the dialog instead of window.alert. The same line shows why a chosen file could not be opened; for a dropped file window.alert stays.
3. In a new src/app/trace/share.css: the dialog is min(460px, calc(94 * var(--vw))) wide with 18px of padding, its header a row with the title at the left and the close button at the right, the name field styled like the search field of the time bar, on its own line under its label.
4. savedLine with an empty name says "Saved 26 Dec", not "From , saved 26 Dec", with a test.

Files: src/core/trace-file.ts, src/app/trace/texts.ts, src/app/trace/Share.tsx, src/app/trace/share.css+, src/app/trace/opened.ts, tests/trace-file.test.ts, tests/trace-text.test.ts, tests/trace-share.test.ts
