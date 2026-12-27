# 535 06: a browser test that reads too early

Rules: English only; edit only the file named below; TypeScript strict; no new comment, and the comment of a helper you change must stay true. Read e2e/tower-info.spec.ts lines 118-165 only.
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.

Why (#535): `reducing the card re-frames the scene` fails now and then. The view starts to move up to a second after the click on a busy machine; settledOffset sees two equal reads before that and calls it settled. Measured: the offset goes from 20 to -127 every time.

1. In that test, before `open` is read, wait with expect.poll until offsetX is not 0, then settledOffset.
2. After each click, wait with expect.poll until the offset has moved at least 50 from the value before the click, then settledOffset. The checks after stay as they are.

Files: e2e/tower-info.spec.ts
