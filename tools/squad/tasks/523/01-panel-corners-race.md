# 523-01: the panel-corners spec survives the list reorder

Rules: English only; edit only the file named below; no new comment; no lint or type suppression; change only the lines named here.
Read e2e/panel-corners.spec.ts.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. The lead runs the browser spec.

Why (#523): the node list shows the file order until the 3D layout arrives, then its rows move to flow order, and Chrome can put the scroll position back to 0. The spec sets `scrollTop` once, so it fails about one run in eight when the rows move right after.

1. In e2e/panel-corners.spec.ts, replace these two lines:

```
  await scroller.evaluate((el) => { el.scrollTop = 200; });
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
```

with one that scrolls again on every poll:

```
  await expect.poll(() => scroller.evaluate((el) => { el.scrollTop = 200; return el.scrollTop; })).toBeGreaterThan(0);
```

Skills: tests

Files: e2e/panel-corners.spec.ts
