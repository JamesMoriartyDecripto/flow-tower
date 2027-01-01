# 595 08: skills installed by another copy are not behind

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; append to the tests, never empty them.
Read bin/skills.js, tests/skills-module.test.ts.
Reuse: `skillTexts(pkgRoot)`, `fileDiffers`, `SKILL_NAMES`. The installed text names its copy as `node <root>/bin/flow-tower.js`, written by `skillTexts` (bin/skills.js:67).
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595, seen in the real trial and in the review): `skillTexts` writes the path of the copy into the texts, and `skillsBehind` compares whole texts. A person with a global install and a clone is told that every skill differs, even when both copies are the same version, and is sent to overwrite them.

1. bin/skills.js, `skillsBehind`: before it compares the files of an installed skill, it reads from that skill's SKILL.md the root of the copy it names. When that root is not `pkgRoot` and its `bin/flow-tower.js` still exists, that root is replaced by `pkgRoot` in the installed texts for the comparison. A root with spaces works, and so do the separators of Windows. When the copy it names is gone, the skill stays different, since its commands no longer work. Nothing is written.
2. tests/skills-module.test.ts, append: skills installed from another root with the same texts (a temporary folder whose name has a space, with a copy of `skills`, `docs/generate-a-tower.md` and a `bin/flow-tower.js` file) are not behind; the same with one edited skill names only that skill; the same after the other root is removed names them as different.

Files: bin/skills.js, tests/skills-module.test.ts
