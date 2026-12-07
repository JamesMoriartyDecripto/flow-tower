# 507-02: TypeScript reads the types of the .mjs modules, so tests import them without @ts-expect-error

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read tsconfig.json, then each test file below before you change it.
Verify: `run typecheck`, then `run test` on each of the seven test files named in step 3; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why: 41 imports in tests/ of plain tools/squad/*.mjs and bin/*.mjs modules carry `// @ts-expect-error plain .mjs without declarations` (or a similar text). They turn off the typecheck for every value those modules export (#507). A run with `allowJs: true` and `checkJs: false` on main gives 41 TS2578 (unused directive) and 55 real type errors in 7 test files that the directives hid.

1. tsconfig.json: add `"allowJs": true` and `"checkJs": false` to `compilerOptions`. Change nothing else.
2. Delete every `// @ts-expect-error` line that sits above an import of a .mjs or .js module in tests/. `run typecheck` lists each one as TS2578. Delete only the directive line.
3. Fix the type errors `run typecheck` then reports. On main they are in tests/squad-runner-judge.test.ts (21), tests/squad-runner-fix-paths.test.ts (12), tests/squad-runner-deps.test.ts (9), tests/squad-runner-plan.test.ts (4), tests/squad-live-acceptance.test.ts (4), tests/squad-roles.test.ts (3), tests/squad-runner-cli.test.ts (2). Fix each in the test, never in tools/ or bin/:
   - "possibly null" (TS18047, TS2531) on a value the test has just asserted: narrow it with the assertion's result (`if (!x) throw new Error('...')` or `expect(x).not.toBeNull()` followed by a guard), never with `!` and never with `as any`.
   - a missing property (TS2741) in a test's fake dependency object: add the property with a fake of the shape the module calls.
   - indexing a typed object with a `string` (TS7053), as in `ROLES[name]`: type the key as `keyof typeof ROLES`, or narrow it with the module's own guard (`isRole`).
   - TS2322 and TS2345: make the test value match the type the module expects.
   Never change what a test asserts. If a fix would change an assertion, stop and say so in Known gaps.
4. If `run typecheck` reports an error outside tests/, stop and report it in Known gaps without fixing it.

Skills: tests

Files: tsconfig.json, tests/squad-runner-judge.test.ts, tests/squad-runner-fix-paths.test.ts, tests/squad-runner-deps.test.ts, tests/squad-runner-plan.test.ts, tests/squad-live-acceptance.test.ts, tests/squad-roles.test.ts, tests/squad-runner-cli.test.ts, tests/model-benchmark-judges.test.ts, tests/model-benchmark-media.test.ts, tests/model-benchmark-squad-roles.test.ts, tests/model-benchmark-squad-score.test.ts, tests/models-roles.test.ts, tests/pi-adapter-live.test.ts, tests/squad-files-check.test.ts, tests/squad-gate.test.ts, tests/squad-guard.test.ts, tests/squad-ledger.test.ts, tests/squad-log-prune.test.ts, tests/squad-oneshot.test.ts, tests/squad-prompt.test.ts, tests/squad-prs.test.ts, tests/squad-runner-contracts.test.ts, tests/squad-runner-core.test.ts, tests/squad-runner-fix-scope.test.ts, tests/squad-runner-gh.test.ts, tests/squad-step-limit.test.ts, tests/squad-tool-schema.test.ts, tests/squad-truncated.test.ts
