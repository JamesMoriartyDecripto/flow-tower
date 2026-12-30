# 11 06: the package check tests the right things

Rules: English only; edit only the files named below; plain JavaScript in scripts; no new comment.
Read scripts/check-pack.js, .github/workflows/npm.yml, .github/workflows/pages.yml lines 15-30, tests/check-release.test.ts, src/core/schema.ts or src/core/events.ts where the event kinds are listed (`grep -rn "tool.start" src/core`).
Verify: `run typecheck`, `run test tests/check-pack.test.ts`, `run test tests/check-release.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): on a real run the package works, and two checks fail for reasons of their own.

1. `squad init` in an empty repository needs to know how that repository is checked: pass `--check "true"` in the script's call. On Windows `true` is not a command, but the value is only stored.
2. `custom` is not an event kind, so the server drops the event and `emit` still ends with 0. Both `emit` calls use `--kind tool.start --tool check-pack`, and the one with a server keeps its message.
3. The page check closes the browser while the app still polls, and counts the cut request as a failure. Send the event while the page is open, wait for `document.fonts.ready` and until `document.fonts` has at least one face with the status `loaded`, then take the list of problems, and only then close the browser. A request that fails before that point still counts. The fonts matter: an installed copy once answered 403 for them.
4. .github/workflows/npm.yml: the two actions are pinned to the same commits, with the same version comments, as in pages.yml: this job can publish the package. With that version of setup-node set `package-manager-cache: false`, so a release never builds from a cache.
5. tests/check-release.test.ts: every `uses` of npm.yml ends with a 40-character commit.

Files: scripts/check-pack.js, .github/workflows/npm.yml, tests/check-release.test.ts
