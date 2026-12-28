# 559-14: find the local files a file imports

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read src/cli/squad-local.ts.
Start editing after reading the files above: they are all you need, and no other reader of these names exists.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. New file tools/squad/pack-context.mjs, pure, no I/O. It exports `localImports(rel, text, tracked)`: `rel` is the file's path from the repo root with `/`, `text` its content, `tracked` a Set of the repo's tracked paths. It finds the relative specifiers (starting with `./` or `../`) of `from '...'`, `import '...'`, `import('...')` and `require('...')`, single or double quotes, resolves each against the folder of `rel` with `posix` from node:path, and returns the tracked paths they name, each once, in order of appearance. A specifier matches the exact path first; then the path plus `.ts`, `.tsx`, `.mts`, `.mjs`, `.js`, `.jsx`, `.cjs`; then, for one that ends in `.js`, `.jsx` or `.mjs`, the TypeScript twin (`.ts`, `.tsx`, `.mts`); then `/index` plus the same extensions. One that matches nothing is ignored.
2. src/cli/squad-local.ts, `RUNNER_FILES`: add `pack-context.mjs` next to `pack.mjs`.

Tests, in the new file tests/squad-pack-context.test.ts, on the function alone:
- `localImports`: an extension left out, a folder's index, `../`, a package name (ignored), the same file twice (once).

Skills: tests
Files: tools/squad/pack-context.mjs, src/cli/squad-local.ts, tests/squad-pack-context.test.ts
