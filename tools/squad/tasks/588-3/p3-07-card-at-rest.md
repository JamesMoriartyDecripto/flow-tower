# 588 p3-07: the phone card test measures the card at rest

Rules: English only; edit only the file named below; no fixed sleeps; no comment that repeats the code.
Read e2e/tower-info.spec.ts (the test at line 74), src/app/styles.css:137 (`slidein`, 30px over 0.25 s) and :606 (`.towerinfo` uses it).
Reuse: `expect.poll`, already used in e2e/camera.spec.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line. The browser test itself is run by the lead.
Skills: tests

Why (#588): the full suite failed once with `Expected: <= 390, Received: 392.78`. The screenshot shows the card half transparent: it was measured while its entry animation was still moving it.

1. e2e/tower-info.spec.ts, test `on a phone-sized window the open card stays inside the window`: before the box is read, wait until the animations of the card have ended: `await page.locator('.towerinfo').evaluate((card) => Promise.all(card.getAnimations().map((a) => a.finished)))`, returning nothing. The assertions stay as they are: 390 is not loosened.

Files: e2e/tower-info.spec.ts
