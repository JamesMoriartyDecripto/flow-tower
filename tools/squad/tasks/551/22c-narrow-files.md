# 551-22c: a narrow table of files says what it leaves out

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an expected value changes only where this task says so).
Read src/app/trace/board/FilesChart.tsx lines 82-155, src/app/trace/board/Chart.tsx, tests/trace-board-files.test.ts.
Reuse: `labelWidth` of FilesChart.tsx, `Label` and the `height` function of Chart, `countOf`. Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

On a phone only the last phases fit and nothing says that others are missing. The width of the row label is written twice.

1. FilesChart.tsx: when fewer phases are drawn than the table has, a dim label on a line of its own under the rows says `2 earlier phases need a wider window.` (the real number, singular and plural right); the chart is 18px higher only then. A test for the text.
2. FilesChart.tsx: one `labelWidth`, outside the component, used by Row too.
3. Points 1 and 2 are already in the working tree and are right: keep them. Only the test is missing, because a rendered chart always has 720px in a test. So move the two calculations out of the component, as exported functions with a doc comment, and use them there: `phasesThatFit(width, phases)`, how many of the last phases fit in `width`, and `hiddenNote(hidden)`, the sentence, or an empty text for 0. Test both: at 720 all 8 of 8 fit, at 250 fewer do; the sentence for 0, 1 and 2.

Skills: tests
Files: src/app/trace/board/FilesChart.tsx, tests/trace-board-files.test.ts
