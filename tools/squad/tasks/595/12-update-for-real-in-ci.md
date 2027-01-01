# 595 12: the package check updates a global install for real

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep.
Read scripts/check-pack.js whole, src/cli/update.ts (`runUpdate`, `terminalIo`, `UpdateIo`), src/server/update.ts (`updatePlan`).
Reuse: in scripts/check-pack.js `run`, `must`, `step`, `WINDOWS`, `tmp`, `env` and the packed tarball the other steps install; `lib/cli/update.js` of the installed package exports `runUpdate` and `terminalIo`.
Verify: `run check`; then `finish` with the output and a `Known gaps:` line. The lead runs `npm run check:pack`.

Why (#595): the update of a global install was only tried by hand on Linux. This script already runs in CI on Linux, macOS and Windows, with folders that have a space in their name.

1. scripts/check-pack.js: a new step, `a global install updates itself`. It installs the packed tarball with `npm install -g` into a prefix of its own under `tmp`, through `npm_config_prefix` in the environment, never the prefix of the machine. It writes version `0.0.1` in the package.json of that copy. Then a Node child, with its working folder inside that copy and the same environment, imports `runUpdate` and `terminalIo` from the copy's `lib/cli/update.js` and runs the update with `{ ...terminalIo(true), ask: async () => 'y' }` and an info that says a newer release exists, so GitHub is not asked. The step fails unless the child exits 0, its output has `updated 0.0.1 -> ` and the package.json of the copy no longer says `0.0.1`. The import works with Windows paths (a file URL).
2. The step has its own time limit, and it prints the last lines of the output when it fails, as the other steps do.

Files: scripts/check-pack.js
