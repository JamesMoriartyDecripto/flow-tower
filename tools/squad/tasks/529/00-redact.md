# 529 00: redaction without a slow prefix

Rules: English only; edit only the files named below; no comment; no lint or type suppression. What is hidden does not change.
Read lines 1-12 of tools/squad/redact.mjs and of src/core/redact.ts, tests/squad-redact.test.ts lines 60-100.
Verify: `run typecheck`, `run test` on tests/squad-redact.test.ts and tests/trace-redact.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): 1 MB of text takes up to 4 s, and on a busy machine the test of the 5 s limit fails. The prefix `[\w-]{0,40}` before `_key` and `_pass` is tried at every character, and it is not needed: the text before the match stays as it is anyway.

1. In both files, in NAMED, PASSWORD (twice) and UNQUOTED_PASSWORD, delete `[\w-]{0,40}` where it stands right before `_(?:key|pass)` or `_pass`, and nothing else. The two files stay equal, a test compares them.
2. tests/squad-redact.test.ts: in the 1 MB test, run also `'_key'.repeat(250_000)` and `'x_pass'.repeat(166_000)`, each unchanged and under 1000 ms, and lower the limit of the first text to 1000 ms. Add: a name of 60 letters followed by `_key=` and 24 letters has its value hidden and its name kept.

Files: tools/squad/redact.mjs, src/core/redact.ts, tests/squad-redact.test.ts
