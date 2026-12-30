# 11 03: what an installed copy says

Rules: English only; edit only the files named below; plain JavaScript in bin, TypeScript strict in src and tests; no new comment except a one-line doc comment on an exported function.
Read bin/cli-name.js, bin/ts-script.js, bin/flow-tower.js (install-skill, guide), src/server/update.ts, src/cli/copy.ts lines 160-190, src/cli/export.ts lines 85-130, src/cli/printDoc.ts, src/cli/report.ts (how it loads the browser), src/cli/hooks.ts lines 40-70, src/cli/service.ts lines 130-150, tests/npm-name.test.ts, tests/cli-hints.test.ts, and the tests of update (`grep -rl server/update tests`).
Verify: `run typecheck`, `run test tests/installed-words.test.ts`, `run test tests/npm-name.test.ts`, `run test tests/cli-hints.test.ts`, the tests of update; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): these texts assume a git checkout.

1. bin/ts-script.js: `isNpxCopy(pkgRoot)`: true when a path segment is `_npx`, the temporary folder of npx.
2. bin/cli-name.js: in an npx copy the command name is `npx flow-tower`. The rest stays.
3. Files that stay on the machine must not point into the temporary folder of npx, which npm may delete. `install-skill`, `hooks install` (also with `--dry-run`) and `service install`, run from an npx copy, write nothing, print `this copy of Flow Tower is temporary (npx): install it first with "npm install -g flow-tower", then run "flow-tower <the same command>"` and exit with 1. One function for the three.
4. src/server/update.ts: the command of a globally installed copy is `npm install -g flow-tower@latest`. A copy inside a project (its parent `node_modules` has a sibling `package.json`), an npx copy and anything else have none, as today. The checkout keeps its command.
5. The browser for PDFs: when `@playwright/test` cannot be loaded, `export --pdf` and `report` say what to run and exit with 1, with no stack: `PDF printing needs Playwright: npm install -g @playwright/test, then npx playwright install chromium`. In a checkout, where Playwright is a development dependency, the message about the missing browser stays as it is. src/cli/export.ts must not import `@playwright/test` at the top of the file. The same text is the reason of `no-browser` that the server gives when the module is missing.
6. src/cli/copy.ts: the last hint, `npm run simulate`, is printed only in a checkout: the package has no scripts.
7. tests/npm-name.test.ts: the package is now on npm, so its rule changes: the texts may say `npx flow-tower`, `npm install -g flow-tower` and `npm install -g flow-tower@latest`, but never a look-alike name. Replace the test with one that finds every `npx`, `npm i`, `npm install` and `npm exec` whose package name contains `flow` and `tower` and expects exactly `flow-tower`, with an optional `@version`. Keep its scope of files.
8. tests/installed-words.test.ts covers points 1 to 6 with fake paths, without writing in the user's home.

Files: bin/ts-script.js, bin/cli-name.js, bin/flow-tower.js, src/server/update.ts, src/cli/copy.ts, src/cli/export.ts, src/cli/printDoc.ts, src/cli/report.ts (optional), src/cli/hooks.ts, src/cli/service.ts, tests/npm-name.test.ts, tests/installed-words.test.ts+, tests/cli-hints.test.ts (optional)
