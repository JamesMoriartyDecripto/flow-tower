# 535 05: a wheel that counts lines

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/hud/headerScroll.ts, tests/header-scroll.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/header-scroll.test.ts; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#535): a browser may give the wheel in lines (`deltaMode` 1) or pages (2) instead of pixels, and the header would then move 3 pixels a notch.

1. headerScroll.ts: WheelDelta gets `deltaMode: number`. wheelShift turns the vertical delta into pixels first: 16 for a line, the scroller's width for a page. The limits stay the same.
2. Tests: a notch of 3 lines moves 48 px, a page moves the width, both stop at the ends.

Files: src/app/hud/headerScroll.ts, tests/header-scroll.test.ts
