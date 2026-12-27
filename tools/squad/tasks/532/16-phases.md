# 532 16: the phases of the time bar answer the mouse

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no new comment; never change e2e/trace-data.ts. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/trace/TimeBar.tsx lines 1-112, src/app/trace/bar.css lines 60-116, src/app/trace/labels.ts, tests/trace-labels.test.ts, e2e/trace.spec.ts lines 28-34 and the test that hovers an event. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#532): the frame of the visible range (`.win`) lies over the phase buttons and takes the mouse, so their label never appears.

1. bar.css: `.win` gets `pointer-events: none`; the grab cursor goes to `.overview-track`. The grips stay above and keep their cursor.
2. TimeBar.tsx: the drag of the whole window starts from the track: a pointer down that is not on a `.grip` and falls inside the visible range starts it. The track captures the pointer only once the drag has moved, so a plain click reaches the phase button by itself. The code that looks for the phase under the pointer in onUp goes away.
3. A click that ends a drag opens no phase, in Chrome and in Firefox: the phase's onClick does nothing when the pointer moved since its pointer down. A click from the keyboard (`detail` 0) always works. Shift still extends.
4. labels.ts: an event that took under one second shows who did it without a duration, in place of `0 s`.
5. tests/trace-labels.test.ts for point 4. e2e/trace.spec.ts: hovering the first phase shows the `tooltip` with its name and its runs; a click on it opens the phase; after that, dragging inside the visible range moves it and opens no other phase.

Files: src/app/trace/TimeBar.tsx, src/app/trace/bar.css, src/app/trace/labels.ts, tests/trace-labels.test.ts, e2e/trace.spec.ts
