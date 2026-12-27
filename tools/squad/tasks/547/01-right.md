# 547 01: the controls stay at the right

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/hud/Chrome.tsx lines 1-130 and LiveButton, src/app/hud/headerScroll.ts, src/app/styles.css lines 62-90 and 540-548, `grep` `function MicButton` once and read that component, e2e/header.spec.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/header-scroll.test.ts; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#547): when the header is full it scrolls sideways, and the settings, the microphone and LIVE scroll out of sight.

1. Chrome.tsx: after `.topbar-scroll`, a sibling `<div className="topbar-fixed">` holds, in this order: the YAML button, the chip of the live errors, MicButton, LiveButton, the settings. Everything else stays in the scroller, with DemoChip, UpdateChip, SatChip and HubChip after the search.
2. styles.css: `.topbar-fixed` never shrinks, does not wrap, is centred in height, with a gap of 10px. `.topbar-scroll > .crumbs` keeps `flex: 1 0 auto`, so the library and the search stand beside the fixed part.
3. At 900px of width or less: the YAML button is left out when it counts no errors and no warnings, and a chip that counts 0 too (a class `none` on it, set at every width, hidden only here); the words MIC and LIVE are hidden from sight but not from a screen reader (a span with a visually hidden style), the dots stay, and each button is at least 32px wide and high; the gap is 6px. MIC keeps its title.
4. e2e/header.spec.ts: at 390, 640, 800, 1280, 1366, 1920 and 2560 px, with the nested tower and without any scroll: the settings, the microphone (when the page shows one) and LIVE lie inside the window, the space at the right of the settings is at most 24 px, and the current tower's name does not overlap the fixed part. At 390 px the scroller is at least 120 px wide. After a wheel over the header the settings have not moved. The cases that scrolled the settings into view no longer do.

Files: src/app/hud/Chrome.tsx, src/app/styles.css, e2e/header.spec.ts, src/app/hud/MicButton.tsx (optional), src/app/hud/Voice.tsx (optional), src/app/hud/VoiceCaption.tsx (optional)
