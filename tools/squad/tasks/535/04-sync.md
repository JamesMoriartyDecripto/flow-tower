# 535 04: the fade and the name follow what changes

Rules: English only; edit only the files named below; TypeScript strict; no new comment; no lint or type suppression. Every file under Files must change: do not finish before all points are done.
Read src/app/hud/headerScroll.ts, e2e/header.spec.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/header-scroll.test.ts; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#535): a chip that appears in the header, or another interface size, changes what is hidden without a scroll or a resize of the window, so the fade is wrong. And a window made narrow leaves the current name out of sight.

1. headerScroll.ts: the fade is also updated by a ResizeObserver on the scroller and by a MutationObserver on it (childList, subtree, characterData). Both are disconnected with the listeners. The window's resize listener goes away if the observer covers it.
2. When the scroller changes width, the current name is brought into view, unless the focus is inside the scroller (a person typing in the search on a phone must not be moved).
3. e2e/header.spec.ts: a window opened at 1280 with a nested tower and then made 390 wide still shows the current name inside the window; the header has `more-right` at 800 and not at 1920.

Files: src/app/hud/headerScroll.ts, e2e/header.spec.ts
