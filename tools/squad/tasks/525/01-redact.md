# 525-01: remove known kinds of secrets from a text

Rules: English only; edit only the files named below; plain .mjs in tools/squad with no import from src/ and no new dependency; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append to it).
Read prototypes/run-trace/src/clean.js, src/cli/squad-local.ts lines 30-38 (RUNNER_FILES), tests/squad-log-prune.test.ts (how a tools/squad module is tested).
Verify: `run typecheck`, then `run test` on tests/squad-redact.test.ts and tests/squad-init.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): squad runs will be recorded in a local database. Prompts and tool results can hold keys, so every text passes through one function before it is written.

1. New tools/squad/redact.mjs: export `redact(text)`, a string in and a string out. Take the patterns and the replacement order of `clean` in prototypes/run-trace/src/clean.js as they are, including the bounded quantifiers: they were measured against 300,000 characters without spaces. Also export `redactAll(value)`: strings anywhere inside arrays and plain objects are redacted, keys and every other value are kept as they are.
2. src/cli/squad-local.ts: add 'redact.mjs' to RUNNER_FILES, in alphabetical place.
3. New tests/squad-redact.test.ts, with K = 'abcdefghijklmnopqrstuvwxyz0123':
   - K does not survive in: `AWS_SECRET_ACCESS_KEY=${K}`; JSON.stringify({ content: JSON.stringify({ password: K, api_key: K }) }); `Authorization: Bearer ${K}`; `sk-${K}`; `ghp_${K}`; `postgres://u:${K}@h/db`; a PEM private key block that contains K.
   - unchanged: 'the token budget is large', 'const token = readToken()', 'https://github.com/a/b#12', 'max_tokens: 4096'.
   - '/home/ada/x' becomes '~/x'.
   - redactAll({ a: ['/home/ada/x', 3, null], b: { c: `ghp_${K}` } }) equals { a: ['~/x', 3, null], b: { c: '[redacted]' } }.
   - 300,000 times 'a' returns the same text.

4. Continuation: items 1 to 3 are already in the working tree, uncommitted, and their tests pass. Check them against this task, change nothing that is right, and finish.

Files: tools/squad/redact.mjs+, src/cli/squad-local.ts, tests/squad-redact.test.ts+
