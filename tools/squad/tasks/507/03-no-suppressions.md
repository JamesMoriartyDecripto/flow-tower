# 507-03: no lint or type suppression in the repo, and a test keeps it so

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (add to the new one only).
Read src/app/scene/TextBatch.tsx, tsconfig.json, tests/squad-files-check.test.ts (for how a test lists tracked files, if it does).
Verify: `run typecheck` and `run test` on tests/no-suppressions.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish: do not run it yourself.

Why: the repo runs no ESLint (no config, no lint script in package.json), so the 10 `// eslint-disable-line react-hooks/exhaustive-deps` comments in src/ are dead text. `src/app/scene/TextBatch.tsx:3` silences the typecheck with `@ts-expect-error` because troika-three-text ships no types. Nothing stops a new suppression (#507).

1. Delete the trailing `// eslint-disable-line react-hooks/exhaustive-deps` comment, and only that comment, at each of these lines: src/app/live.ts:293, src/app/App.tsx:123, src/app/hud/PhoneTabs.tsx:19, src/app/scene/LayerNodes.tsx:83, src/app/scene/LayerNodes.tsx:84, src/app/scene/LayerNodes.tsx:189, src/app/hud/dialog.ts:34, src/app/scene/Tower.tsx:105, src/app/scene/hudFrame.ts:145, src/app/scene/hudFrame.ts:188. Change no dependency array.
2. New src/types/troika-three-text.d.ts: `declare module 'troika-three-text'` exporting `Text` and `BatchedText` as classes that extend `Mesh` from three, with the members TextBatch.tsx uses (read the file and list each property or method it touches, typed as narrowly as its use allows). Delete the `@ts-expect-error` line in src/app/scene/TextBatch.tsx. `run typecheck` must pass. If a member's type is not clear from its use, type it `unknown` and say so in Known gaps.
3. New tests/no-suppressions.test.ts: list the files git tracks under src/, bin/, tools/, tests/ and e2e/ (`git ls-files` with execFileSync, cwd the repo root) with the extensions .ts, .tsx, .mjs, .js; read each; fail with the list of `file:line` for every line that holds `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` or `eslint-disable`. Build the four markers from parts (for example `'@ts-' + 'ignore'`) so the test file does not match itself. Name the test by what it proves: `no tracked source file silences the typecheck or a linter`. Add a second case that runs the same matcher on an inline sample string holding one of each marker and expects four hits, so the test cannot pass with a broken matcher.

Skills: tests

Files: src/app/live.ts, src/app/App.tsx, src/app/hud/PhoneTabs.tsx, src/app/scene/LayerNodes.tsx, src/app/hud/dialog.ts, src/app/scene/Tower.tsx, src/app/scene/hudFrame.ts, src/app/scene/TextBatch.tsx, src/types/troika-three-text.d.ts+, tests/no-suppressions.test.ts+
