# 595 10: every command of the installed texts is quoted

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; append to the tests, never empty them.
Read bin/skills.js (`procedure`, `skillTexts`), tests/skills-module.test.ts.
Reuse: `shellPath`, `skillTexts(pkgRoot, { namedRoot })`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#595, found by reading the texts after step 09): `procedure` turns every `<flow-tower>/` into the raw root, so for a copy in `/my projects/ft` five commands of procedure.md, `validate` and `audit` among them, read `node /my projects/ft/bin/flow-tower.js …` and do not run. SKILL.md is right since step 09.

1. bin/skills.js, `procedure`: `<flow-tower>/bin/flow-tower.js` becomes the CLI path through `shellPath`, before the other `<flow-tower>/` are filled in. The sentence "Commands below use this checkout: …" keeps its text. The path of the CLI is built once in the function.
2. tests/skills-module.test.ts, append: for a `namedRoot` with a space, no text of `skillTexts` has `node ` followed by the raw path of the CLI, and the `validate` and `audit` commands of `flow-tower/procedure.md` hold the quoted one; for a plain `namedRoot` no quote is added.

Files: bin/skills.js, tests/skills-module.test.ts
