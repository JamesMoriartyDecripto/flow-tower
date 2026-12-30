# 574 08: the colour of the mark's icon and the look of the message page

Rules: English only; edit only the files named below; no new comment.
Read src/app/trace/print/print.css, src/app/trace/print/AnalysisPrint.tsx (`fail`), src/app/doc/doc.css (`.mark-icon`, `.doc`, `.doc-message`).
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line.

The print page does not load doc.css, so two rules are missing there. In print.css:

1. The icon of the letterhead mark has the accent colour of page.css (`var(--accent)`) and `display: block`, as in the tower document.
2. The page with one sentence (`main.doc-message`, shown for an unknown view or job, or a tab opened by hand) has the width, padding and margins it has in the tower document.

Files: src/app/trace/print/print.css
