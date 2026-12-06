# 499-03: the readCited comment goes back above readCited

Rules: English only; edit only Files; change only the lines this task names. Verify: run tests/devops-studio-quotes.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.

Why (#499 review): in examples/devops-studio/scripts/check-grounded.mjs, lines 12-15 read

```
/** Text of the file, or { error } when it cannot be read inside the repo. */
const CITE = /^([^/:@\s]+)\/([^:@\s]+?)(?::(\d+(?:[-,]\d+)*))?(?:@([0-9a-f]{7,40}))?$/;

function readCited(repo, path, withLines = false) {
```

so the comment describes `readCited` but sits on `CITE`.

1. Put `CITE` first with its own one-line comment `// One citation: repo/path, optional lines (a, a-b, a,b), optional @commit.`, then a blank line, then the existing comment `/** Text of the file, or { error } when it cannot be read inside the repo. */` directly above `function readCited`.

Files: examples/devops-studio/scripts/check-grounded.mjs
