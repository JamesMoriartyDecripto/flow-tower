# 535 02: the header scrolls and shows where you are

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/hud/Chrome.tsx lines 1-125, src/app/hud/headerScroll.ts, src/app/styles.css lines 44-80, src/app/hud/phone.css where it names topbar. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#535): the path of towers must always be readable, with a way back to the tower above.

1. Chrome.tsx: inside the header one div `topbar-scroll` holds every present child. The header keeps its frame and corners; the div scrolls sideways (`overflow-x: auto`, no visible scrollbar) and its children have `flex: none`, except the search, which may shrink to 160 px. No label wraps.
2. The path moves right after Spaces, before the Library button. The names of the towers above are cut at 22ch with an ellipsis and the full name in `title`; the current one is never cut.
3. When the stack changes, the current name is scrolled into view (`scrollIntoView({ inline: 'nearest', block: 'nearest' })`).
4. A non-passive wheel listener on the div uses wheelShift, with preventDefault only when it is not 0.
5. The classes `more-left` and `more-right` on the header, from edges() on scroll, on resize and when the stack changes, draw a 24 px fade on that side.
6. If a chip of the header opens a panel positioned inside the header, it must not be cut by the scrolling div: check SatChip, HubChip and UpdateChip, and say in Known gaps what you found.

Files: src/app/hud/Chrome.tsx, src/app/styles.css, src/app/hud/phone.css (optional), src/app/hud/LiveChips.tsx (optional), src/app/hud/headerScroll.ts (optional), tests/header-scroll.test.ts (optional)
