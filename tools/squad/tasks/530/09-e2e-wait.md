# 530 09: a browser test waits for the first tower

Rules: English only; edit only the file named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression.
Read e2e/trace.spec.ts lines 1-35 and 95-140. All you need is here and in that file: do not search further.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish. You cannot run Playwright.
Skills: tests

Why (#530): openTower opens a tower as soon as the store exists, before the page has opened the one in its address, which then takes its place: the test sees the wrong tower.

1. openTower: the waitForFunction waits until the store holds a workspace and its `stack` has at least one tower (`store.getState().workspace && store.getState().stack.length > 0`), then the evaluate opens the other. One type for window.__flowTower, declared once at the top of the file and used by openTower.

Files: e2e/trace.spec.ts
