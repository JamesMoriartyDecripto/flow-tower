# 547 04: the notes of the tower file stay reachable on a small window

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change: do not finish before all points are done.
Read src/app/hud/Chrome.tsx lines 20-125 and 355-385, src/app/styles.css (search `topbar-fixed`), e2e/header.spec.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#547, review): the validation panel also lists issues of level `info`. At 900px or less the button that opens it is hidden when errors and warnings are 0, so a tower with only notes has no way to show them.

1. Chrome.tsx: the button gets the class `none` only when the tower has no issue of any level. When errors and warnings are both 0 and there are notes, the button also holds a chip `YAML {n} INFO` with the class `info-only`.
2. styles.css: `.info-only` is not displayed above 900px and is displayed at 900px or less, so a wide header looks as it does now.
3. header.spec.ts: two cases at 800px. The test changes the issues of the open tower in the store with a new object (never in place): with one `info` issue the chip is visible and a click opens `.issues` with its message; with no issue the button is hidden.

Files: src/app/hud/Chrome.tsx, src/app/styles.css, e2e/header.spec.ts
