# 464-06: the steward shows a gate crash as GATE ERROR

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself. Verify: run test on tests/squad-prs.test.ts.
Read tools/squad/prs.mjs (summaryRow line 136, the gate call lines 333-345), tools/squad/runner-deps.mjs (gate, how it tells a crash from NOT READY), tests/squad-prs.test.ts.

Why: gate.mjs exits 1 for NOT READY and for a crash. The steward reads any nonzero exit as NOT READY and drops stderr, so a crash shows as an empty NOT READY row.

1. Add and export a pure `gateLabel({ code, stdout, stderr })` returning { label, text }: code 0 is READY with stdout; stdout starting with 'NOT READY' is NOT READY with stdout; anything else is 'GATE ERROR' with text `gate failed to run: <first stderr line>`. Use it for the row's gate column and the returned gate text.
Append to tests/squad-prs.test.ts: the three cases of gateLabel.
Files: tools/squad/prs.mjs, tests/squad-prs.test.ts
