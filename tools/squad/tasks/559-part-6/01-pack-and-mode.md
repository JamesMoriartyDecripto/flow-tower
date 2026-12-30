# 559 part 6, 01: a pack and a one-request mode for the lead judge

Rules: English only; edit only the files named below; plain JavaScript in tools/squad, TypeScript strict in tests; no new comment.
Read tools/squad/mode.mjs, tools/squad/pack.mjs, tests/squad-mode.test.ts, tests/squad-pack.test.ts lines 1-50.
Reuse: everything pack.mjs already does (merge base, secret filter, `fileBlocks`, trimming to `--max-kb`): the judge's pack is the same code with another head.
Verify: `run typecheck`, `run test tests/squad-mode.test.ts`, `run test tests/squad-pack.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#559): the judge gets the findings with no code and reads it file by file, sending the whole conversation again at each turn. It must be able to answer in one request, on a pack.

1. mode.mjs: `pickMode` for the role `lead-judge`: with `oneshot` it gives `{ mode: 'oneshot', why: 'flag' }`; with `batch` it throws `lead-judge has no batch: use --oneshot or --loop`; with no flag, whatever the pace, it is `{ mode: 'loop' }` as today. `--oneshot` with `--loop` still throws the exclusive error. Every other role and message stays the same.
2. pack.mjs: `--role lead-judge` is accepted (usage text too). Its output is the text of `--brief`, then the diff, then the files of `--files`, in the order given. It has no title, no review rules, no FOCUS, no answer format and no `Reviewed commit` or `Merge base` line. For this role the diff covers the whole change, tests included, as `--context` does for the others, and the files are only those of `--files`: neither the changed files nor their imports are added. `--brief` is required for this role: without it, print the usage and exit 1. Output for reviewer and security stays byte for byte the same.
3. squad-mode.test.ts: new cases for the four `lead-judge` answers above.
4. squad-pack.test.ts: new cases. In the test repo add a second changed file `tests/a.test.ts` in the case itself. With `--role lead-judge --files src/a.ts` the output starts with the brief text, holds the diff of both files and `### src/a.ts` with numbered lines, and has no `### tests/a.test.ts`, no `Focus:`, no `"verdict"` and no `Reviewed commit:`. Without `--brief` (spawn it in the case, since the helper always passes one) it exits 1 with the usage.

Files: tools/squad/mode.mjs, tools/squad/pack.mjs, tests/squad-mode.test.ts, tests/squad-pack.test.ts
