# 464-07: the pack states the gate's rule for a misquoted finding

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself. Verify: grep the new sentence in tools/squad/pack.mjs and run test on tests/squad-pack.test.ts if it exists.
Read tools/squad/pack.mjs (line 70), tools/squad/gate.mjs (readiness, lines 88-100 and 128-137), examples/dev-squad/roles/reviewer.md.

Why: pack.mjs tells both passes a misquoted finding "is dropped as unverified". The gate lists it instead, and an unverified critical, high or unknown-severity finding still blocks.

1. On line 70 replace "A finding whose quote is not at that line is dropped as unverified, so never paraphrase it and never cite a line you were not shown." with "A finding whose quote is not at that line is listed as unverified, and an unverified critical or high finding still blocks the merge, so never paraphrase it and never cite a line you were not shown." If a test asserts the old sentence, update only that assertion and add the test file to this step's Files.
Files: tools/squad/pack.mjs
