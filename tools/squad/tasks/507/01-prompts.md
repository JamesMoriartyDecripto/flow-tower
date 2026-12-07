# 507-01: every squad prompt carries the pstack comment rule, and the reviewer judges comments

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read tools/squad/config.mjs, tools/squad/pack.mjs, tests/squad-config.test.ts.
Verify: `run typecheck` and `run test` on tests/squad-config.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why: every squad prompt says "comments explain why" (`styleRules` and `taskRules` in tools/squad/config.mjs). The maintainer's rules keep only five kinds of comment and reshape our own code until it needs no "why" (#507). The reviewer focus in tools/squad/pack.mjs ends with "Do not comment on style", so no pass judges the comments a step adds.

1. tools/squad/config.mjs, `styleRules`: replace the words `comments explain why` with this exact text (keep the rest of the sentence as it is):
   `comments: add none except a license header, a doc comment on an exported API, a note on behaviour forced by code we cannot change (a dependency, platform, vendor or protocol), an issue or RFC link for a constraint the code cannot express, or a formatter directive; when our own code needs a comment to be understood, rename, extract or type it instead; leave the comments on lines the task does not touch; never add a lint or type suppression (@ts-ignore, @ts-expect-error, @ts-nocheck, eslint-disable)`
2. tools/squad/config.mjs, `taskRules`: replace `comments explain why` with `no comment but the kinds the style rules keep; no lint or type suppression`.
3. tools/squad/pack.mjs, `FOCUS.reviewer`: replace `Do not comment on style.` with `Judge every comment the change adds or edits against the comment rule of the style rules: one outside the kinds it keeps is a finding (low, or medium when it explains our own code instead of reshaping it) that names the symbol to rename, extract or type. Any lint or type suppression the change adds is a medium finding. Do not comment on formatting.`
4. tests/squad-config.test.ts, `describe('squad style setting (#404)')`: the comment rule changes on purpose. Update `OLD_STYLE` and `OLD_TASK` to the new default texts, so the test still proves that a repo with no squad.json gets the default text. Rename the two constants to `DEFAULT_STYLE` and `DEFAULT_TASK`, rename the test to `with no squad.json the style and task rules are the default text`, and delete the two comments above the constants. Add one case: `styleRules()` contains `rename, extract or type it instead` and `taskRules()` contains `no lint or type suppression`.

Skills: tests

Files: tools/squad/config.mjs, tools/squad/pack.mjs, tests/squad-config.test.ts
