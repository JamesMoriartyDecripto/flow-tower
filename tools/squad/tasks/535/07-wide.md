# 535 07: on a wide window the controls stay at the right

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change: do not finish before all points are done.
Read src/app/styles.css lines 60-86, e2e/header.spec.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/header-scroll.test.ts; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#535): `.topbar-scroll > * { flex: none; }` cancels the `flex: 1` of the path, so when the header is not full the microphone, LIVE and the settings slide to the left. Measured in the app with one name: 90 px of empty space after the settings button at 1440 px, 570 at 1920, 1210 at 2560; before this branch it was 19 at every width.

1. styles.css: after that rule, `.topbar-scroll > .crumbs { flex: 1 0 auto; }`: the path takes the free space and never shrinks. In the rule of `.crumbs`, drop `flex: 1` and `min-width: 0` if nothing else needs them.
2. e2e/header.spec.ts: at 1440, 1920 and 2560 px, with a tower that has no parent (openPath with one project of the library), the space between the right edge of `.topbar` and the right edge of the settings button is at most 24 px. At 1920 and 2560 the same with the nested tower the file already opens. At 1920 with one name the header has neither `more-left` nor `more-right`; at 800 with the nested tower it has `more-right`.

Files: src/app/styles.css, e2e/header.spec.ts
