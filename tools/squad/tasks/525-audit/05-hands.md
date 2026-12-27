# 525-audit 05: Share, touch and the interface size

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read src/app/trace/{Share,FrameEdge,Lanes,TimeBar,TowerTip,EventDetails,AnalysisWork,chartParts}.tsx, src/app/trace/laneHands.ts, src/app/trace/{bar,trace,share}.css, src/app/hud/Tooltip.tsx (uiScale), src/app/hud/dialog.ts, src/app/App.tsx (useKeyboard), tests/trace-drag.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-drag.test.ts and tests/shortcuts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): an audit proved these in the browser.

1. Share.tsx: while the dialog is open, trace keys do nothing behind it (stop the keydown at the dialog) and the Share button stays mounted, so focus returns to it. The dialog is drawn with createPortal in document.body, so it is not zoomed twice.
2. Interface size: the HUD is zoomed by --ui-scale, so client pixels must be divided by it. Export uiScale from hud/Tooltip.tsx, and use it for the box drawn in Lanes and for the place of TowerTip. idsIn keeps client pixels.
3. Touch: `touch-action: none` on the grips, the window and the frame edges; the lanes take `touch-action: pan-y`. Lanes has onPointerCancel, which drops the box and the scrub. FrameEdge stops the propagation of the arrow keys it uses.
4. EventDetails uses className "err" and AnalysisWork "link", which no style of this space defines: add both to trace.css with the tokens the other styles use (--live-error; the link looks like a text button). In compact mode the names are 84px in CSS and 122 in Lanes: Lanes measures the width of a name cell instead of keeping its own constant. Chart dots with role button answer Space as well as Enter.

Files: src/app/trace/Share.tsx, src/app/trace/FrameEdge.tsx, src/app/trace/Lanes.tsx, src/app/trace/TowerTip.tsx, src/app/hud/Tooltip.tsx, src/app/trace/bar.css, src/app/trace/trace.css, src/app/trace/share.css (optional), src/app/trace/TimeBar.tsx (optional), src/app/trace/laneHands.ts (optional), src/app/trace/Playhead.tsx (optional), src/app/trace/chartParts.tsx (optional), src/app/trace/AnalysisCost.tsx (optional), src/app/trace/AnalysisTime.tsx (optional), src/app/trace/EventDetails.tsx (optional), src/app/trace/AnalysisWork.tsx (optional), tests/trace-drag.test.ts (optional)
