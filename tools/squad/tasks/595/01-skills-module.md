# 595 01: the installed skills in a module of their own

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; `bin/` is plain JavaScript, `src/` TypeScript.
Read bin/flow-tower.js (`SKILL_TARGETS`, `absolutizeOutboundLinks`, `procedure`, the `install-skill` block), bin/cli-name.js, tests/cli.test.ts (the install-skill cases).
Reuse: move that code, do not write it a second time. `shellPath` and `npxRefusal` in bin/cli-name.js.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595): `flow-tower update` must compare the installed skills with the texts that install-skill writes. That code lives inside the entry file, where nothing can import it. No behaviour changes in this step.

1. New bin/skills.js exports `SKILL_TARGETS`, `procedure(pkgRoot)`, `skillTexts(pkgRoot)` and `installSkills({ pkgRoot, folder })`.
   - `skillTexts` gives a Map from each path under the skills folder (`flow-tower/SKILL.md`, `flow-tower/procedure.md`, `flow-tower-squad/SKILL.md`, ...) to the exact final text install-skill writes today, for every file of the eleven skills. Files in sub-folders are included, with the same text as in the package.
   - `installSkills` writes them into `folder` and returns the skill folders in today's order.
2. bin/flow-tower.js uses the module for `guide` and `install-skill`; the moved code and the imports nobody uses go. Output, messages and exit codes stay as they are.
3. New tests/skills-module.test.ts: after `installSkills` into a temporary folder every file equals its text in `skillTexts`; every folder of `skills/` is in the Map; no text contains `{{FLOW_TOWER_CLI}}`.

This step already ran once: keep that work and correct two things.

4. The keys of the Map always use `/`, on Windows too. Today they come from `relative`, which gives `\\` there, while `FLOW_TOWER_SKILL`, `flow-tower/procedure.md` and the `startsWith` test use `/`: on Windows `flow-tower/SKILL.md` would get the text of the other skills. Turn the separator into `/` once, where the key is made, and drop the two-separator test in the test file.
5. A file that can be run keeps its mode, as the copy did before: `installSkills` writes each file with the mode it has in the package.
6. tests: every key of the Map has no backslash, and `flow-tower/SKILL.md` links to `procedure.md`.

Files: bin/skills.js+, bin/flow-tower.js, tests/skills-module.test.ts+
