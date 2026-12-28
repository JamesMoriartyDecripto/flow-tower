# 551-15b: the head of the board reads at a glance

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read src/app/trace/board/Head.tsx, src/app/trace/board/board.css, src/app/trace/charts.css.
Reuse: `.trace-charts .row` of charts.css for a button that is a line of text; `var(--cyan)` or the link colour already used in src/app/styles.css for links (search it). Search src/app/trace before writing a helper.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Seen at 1600x900: the title is a small orange line in capitals (the rule `.trace-charts h1`), the list on the right has the browser's own margins and takes 350px for three items, the head has no frame, and `Open … in the tower` and `Show 3 more` look like plain text.

1. board.css: `.head` has the frame of a card (border 1px var(--line-soft), padding 14px 18px, margin-bottom 14px); its h1 is 600 26px var(--ui), white, no capitals, margin 4px 0 8px; `.answer` is 500 17px var(--ui) with line-height 1.35; every p, ol and li in it has margin 0 except 8px between two items; the reason under an item is 14px; ol has padding-left 22px.
2. Head.tsx: the two buttons get the class `link`, and board.css gives `.head .link` the link colour and an underline on hover and focus.

Skills: tests
Files: src/app/trace/board/Head.tsx, src/app/trace/board/board.css, tests/trace-board-top.test.ts (optional)
