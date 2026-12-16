# 511-09: drop three comments outside the kinds the style rules keep

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines.
Read src/app/doc/doc.css (the `.tower-figure` and `.tower-plate` rules), src/report/fonts.ts (the top of the file).
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why (#511, review of part A): these three comments, added in this pull request, narrate our own code. Code-standards rule 7 keeps a doc comment on an exported API but not a module header or a note on our own CSS.

1. src/app/doc/doc.css: delete the line `/* The plate is the dashboard's dark field, with the doc's rounded frame; the drawing fills the width. */` and the line `/* A fixed height: every chapter's 3D view takes the same space on page A. */`. Change no rule.
2. src/report/fonts.ts: delete the block comment at the top of the file (from `/*` to ` */`, the lines that start "The brand faces the report prints with" and "and does not fall back") and the blank line after it, so the file starts with its imports. Keep the doc comment on `fontFacesCss`.

Files: src/app/doc/doc.css, src/report/fonts.ts
