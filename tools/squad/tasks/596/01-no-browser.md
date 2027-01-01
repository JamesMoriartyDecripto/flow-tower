Rules: read `tools/squad/skills/code-standards.md` and `tools/squad/skills/tests.md` first. Append or change only what is named here; never rewrite or empty an existing test file.

Read first: `tests/global-tmp.ts`, `tests/test-tmpdir.test.ts`, `tests/cli-tower-names.test.ts` lines 12-35 and 150-170.

Reuse: `tests/global-tmp.ts` already sets and restores environment variables for the whole run (`FLOW_TOWER_URL`, lines 46-78); `sandbox` and `towerFolder` in `tests/cli-tower-names.test.ts:15` and `:28`. Vite reads `BROWSER`: the value `none` opens nothing (`node_modules/vite/dist/node/chunks/node.js:15613`). Nothing else to add.

Why: `tests/cli-tower-names.test.ts:156` runs `flow('serv', '--json')` on a folder that exists. The CLI starts a real server on port 5317 and opens the developer's browser, until the 20 s timeout kills it (#596). Its check can never fail either: the CLI prints `Did you mean` with a capital D and the test looks for `did you mean`.

1. `tests/cli-tower-names.test.ts`, test `resolves an existing folder near a command name as a path, with no suggestion`: run `flow('serv', '--bogus')` instead. It stops at the unknown option, after the name is resolved. Check status 1, stderr not matching `/did you mean/i`, stderr containing `--bogus`.
   In the next test, `does not suggest a command for a library folder named like one, and reaches option parsing`, make the same check ignore case: `not.toMatch(/did you mean/i)`. Do the same in `tests/cli-help.test.ts:157`, which has the same mistake.
2. `tests/global-tmp.ts`: set `env.BROWSER` to `none` for the run, saved and restored exactly like `FLOW_TOWER_URL`. Extend the header comment that explains `FLOW_TOWER_URL` with one line: no test opens the developer's browser, even one that starts a server by mistake (#596).
3. `tests/test-tmpdir.test.ts`: append one test to the existing `describe`: inside a run `env.BROWSER` is `none`; `globalTmp()` called with `env.BROWSER` set to another value sets `none`, and its teardown puts that value back. Restore `env.BROWSER` in a `finally`.

Verify: run check. Then `finish` with a `Known gaps:` line.

Files: tests/cli-help.test.ts, tests/cli-tower-names.test.ts, tests/global-tmp.ts, tests/test-tmpdir.test.ts
