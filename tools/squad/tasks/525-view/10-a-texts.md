# 525-view 10a: a long text, when it is asked for

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{store,time}.ts, src/server/traces.ts, src/app/hud/MarkdownView.tsx.
Verify: `run typecheck`, `run test` on tests/trace-text.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/texts.ts: `textOf(hash)` asks /api/traces/text once per hash and remembers the answer; a 404 resolves to undefined. The store of a job opened from a file may bring its own bodies: `setTexts(record)` puts them first. tests/trace-text.test.ts: one request per hash, 404, a refused request is not remembered, setTexts first.
2. New src/app/trace/RawText.tsx: a `<details>` with a label and the size; the body is asked for when it opens. It shows Markdown through MarkdownView (no files, onOpen does nothing) with a button "Show the exact text" that switches to a `<pre>`; JSON goes straight to an indented `<pre>`. Without a body: "Prompts and results are kept for 14 days. This one is gone."

Files: src/app/trace/texts.ts+, src/app/trace/RawText.tsx+, src/app/trace/trace.css (optional), tests/trace-text.test.ts+
