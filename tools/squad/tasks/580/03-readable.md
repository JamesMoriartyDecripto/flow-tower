# 580 03: the texts of a call are readable

Rules: English only; edit only the files named below; TypeScript strict; no new comment except a one-line doc comment on an exported function.
Read src/app/trace/RawText.tsx, src/app/trace/texts.ts, src/app/trace/EventDetails.tsx lines 110-175, src/app/trace/RawEvent.tsx, src/app/trace/trace.css lines 130-160, e2e/trace.spec.ts lines 104-165.
Reuse: `stringify` of the `yaml` package (a dependency already used in src/app/hud/MarkdownView.tsx:6); `MarkdownView`.
Verify: `run typecheck` and the new test file; `finish` with the output and a `Known gaps:` line. The browser tests are run after you.
Skills: tests

Why (#580): `Answer` is rendered as Markdown and loses its line breaks. `Sent` is JSON whose long strings are one line full of `\n`. A report or a prompt that is JSON is rendered as Markdown too. "Show the exact text" cannot be undone.

1. texts.ts: export `asYaml(text: string): string | undefined`. A body that parses as a JSON object or array gives `stringify(value, { lineWidth: 0 })`. Anything else, including a JSON string, number or `null` and text that does not parse, gives `undefined`.
2. RawText.tsx: remove `indented` and the format `json`; the formats are `markdown` and `plain`. `Body` shows, in this order: the exact text in a `<pre>` when `exact` is on; the YAML of `asYaml` in a `<pre>` when there is one, whatever the format; Markdown for `markdown`; a `<pre>` for `plain`. When the readable view differs from the exact text (YAML or Markdown), a button toggles between them: `Show the exact text`, and `Show the formatted text` while the exact text is shown. A plain body that is not JSON has no button.
3. EventDetails.tsx and RawEvent.tsx: `Sent` and `Answer` are `plain`. Prompts, reports and reasons stay `markdown`.
4. trace.css: replace the rule `.raw-text .md-view pre` with one rule `.raw-text pre`: its four declarations, plus `overflow-wrap: anywhere`, `margin: 6px 0`, `padding: 10px 14px`, and the background `color-mix(in srgb, var(--plate) 70%, transparent)`.
5. New tests/trace-readable.test.ts for `asYaml`: an object whose string holds two lines gives the block form (`content: |` and each line on its own, no `\n` characters written as text), and parses back to the same data; a string longer than 200 characters stays on one line; an array gives YAML; cut JSON, plain text, `"text"`, `12` and `null` give `undefined`.
6. trace.spec.ts, after the test of step 01: a test named "a call shows its input line by line and its answer as it is, and the exact text can be undone". Open the call on `src/cart.ts`. The first `<pre>` under Sent contains `content: |` and, on lines of their own, both lines of the content. The `<pre>` under Answer has the exact text `Edited src/cart.ts\n  1 line changed` (compare `textContent`). A click on `Show the exact text` shows the JSON; a click on `Show the formatted text` brings `content: |` back.

The points above are already in the working tree from an earlier run of this step, checked and right: keep that work. One thing is left, in e2e/trace.spec.ts, test "a call shows its input line by line…": `toHaveText` with a string ignores line breaks and indentation, so the assertion on `answer` does not prove them. Replace it with `await expect.poll(() => answer.textContent()).toBe('Edited src/cart.ts\n  1 line changed');`. Change nothing else.

Files: src/app/trace/texts.ts, src/app/trace/RawText.tsx, src/app/trace/EventDetails.tsx, src/app/trace/RawEvent.tsx, src/app/trace/trace.css, tests/trace-readable.test.ts+, e2e/trace.spec.ts
