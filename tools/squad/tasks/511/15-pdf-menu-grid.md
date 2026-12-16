# 511-15: the PDF menu lines its Print view buttons up in one column

Rules: English only; never touch secret files; edit only the file named below; no comment but the kinds the style rules keep; no lint or type suppression.
Read src/app/hud/PdfMenu.tsx (`levelRow` and the `.pdf-menu-list` container).
Verify: `run typecheck`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself. Do not run the e2e suite: the lead runs it.

Why (#511): the lead looked at the menu in a browser after step 12. Each row is a flex row of the level's label button and its `Print view` button. The labels differ in length, so the four `Print view` buttons sit at four different x positions and the menu reads ragged.

1. src/app/hud/PdfMenu.tsx:
   - The `.pdf-menu-list` div gets `style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}`.
   - Each row div returned by `levelRow` keeps its `key` and becomes `style={{ display: 'contents' }}` (it stays in the DOM, so `.pdf-menu-list > div` still finds the row).
   - The label button gets `style={{ textAlign: 'left' }}`. The `Print view` button keeps its style and class.
   Change nothing else.

Files: src/app/hud/PdfMenu.tsx
