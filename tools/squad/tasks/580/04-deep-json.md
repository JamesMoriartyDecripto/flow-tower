# 580 04: a body YAML cannot show stays as it is

Rules: English only; edit only the files named below; TypeScript strict; no new comment.
Read src/app/trace/texts.ts lines 1-16, src/app/trace/RawText.tsx lines 1-15, src/app/trace/RawEvent.tsx lines 1-8, tests/trace-readable.test.ts. All you need is there.
Verify: `run typecheck` and `run test tests/trace-readable.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#580, security pass): `JSON.parse` accepts arrays nested 2,000 deep, but `stringify` of `yaml` throws a RangeError on them. A `.tower` file from someone else can hold such a text, the error happens while React renders, and nothing catches it.

1. texts.ts: `asYaml` also gives `undefined` when `stringify` throws, with one `try` around the parse, the object check and the conversion. Its doc comment says that a body YAML cannot show gives undefined.
2. RawText.tsx exports its type `Format`, and RawEvent.tsx uses it in place of its own `'markdown' | 'plain'`.
3. trace-readable.test.ts: a new case: `'['.repeat(5000) + ']'.repeat(5000)` gives `undefined`, and `'['.repeat(20) + ']'.repeat(20)` gives a string.

Files: src/app/trace/texts.ts, src/app/trace/RawText.tsx, src/app/trace/RawEvent.tsx, tests/trace-readable.test.ts
