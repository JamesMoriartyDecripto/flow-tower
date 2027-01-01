# 595 04: update says which installed skills are behind

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; `bin/` is plain JavaScript, `src/` TypeScript.
Read bin/skills.js, src/cli/update.ts, tests/skills-module.test.ts.
Reuse: `SKILL_TARGETS`, `skillTexts`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595): installed skills stay old after an update and nothing says so. On a real machine five were behind and one was missing.

1. bin/skills.js: `skillsBehind({ pkgRoot, home })` looks at the user folder of each target, each folder once, and only where at least one Flow Tower skill is installed. It gives, per folder, a target name, the skills that differ (any file with another text, or missing) and the skills not installed.
2. src/cli/update.ts: after an update, and when already up to date, print for each such folder the names and `flow-tower install-skill --target <target>`, and say that it replaces those files, edits included. Nothing to say, no line. The exit code does not change. `--json` adds `skills` when there is something.
   The module is loaded with a dynamic import at that moment, so after an update the new version's texts are compared.
3. Tests: a fresh install has nothing behind; one changed file, one missing skill, a folder with no Flow Tower skill, and two targets that share `.agents/skills` are each covered.

Files: bin/skills.js, src/cli/update.ts, tests/skills-module.test.ts, tests/update-cli.test.ts
