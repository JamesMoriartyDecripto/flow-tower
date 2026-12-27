# 547 03: browser cases that start from the right place

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change: do not finish before all points are done.
Read e2e/header.spec.ts lines 140-175, e2e/layout.spec.ts lines 100-140. All you need is here and in those files: do not search further.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#547): four cases fail and the app is right. With the controls out of the scroller, the header no longer overflows at 800 px. After a click on a tab the focus is in that panel, where PageDown scrolls it by design; with the focus on the scene the 14 layers are walked as expected.

1. header.spec.ts: the case of the right fade and the case of the wheel use 640px, in the title too.
2. layout.spec.ts, the case of the Layers panel: before pressing PageDown, take the focus off the tab (blur the active element).

Files: e2e/header.spec.ts, e2e/layout.spec.ts
