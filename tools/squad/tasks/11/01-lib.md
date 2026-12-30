# 11 01: the command line runs from an installed package

Rules: English only; edit only the files named below; plain JavaScript in bin, TypeScript strict in src and tests; no new comment except a one-line doc comment on an exported function.
Read package.json, tsconfig.json, .gitignore, bin/commands.js, bin/flow-tower.js lines 60-160 and 375-390, src/core/trace-job.ts lines 1-5, tests/cli-hints.test.ts lines 1-40.
Verify: `run typecheck`, `run test tests/ts-script.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): Node does not strip types from files under `node_modules`, so a package from npm cannot run src/cli/*.ts. The TypeScript is compiled when packing, file by file, into `lib/` with the same folders as `src/`, so paths built from `import.meta.url` keep working. A checkout never uses `lib/`, even when a pack left one behind.

1. tsconfig.lib.json: extends tsconfig.json, with `noEmit` false, `allowJs` false, `noCheck` true, `rewriteRelativeImportExtensions` true, `rootDir` `src`, `outDir` `lib`, `types` `["node"]`, `include` only src/cli, src/server, src/core, src/report. A trial of it compiles in half a second. `tsc` does not check types here: `npm run typecheck` does.
2. package.json: script `build:lib` removes `lib` and runs `tsc -p tsconfig.lib.json` (it must work on Windows too: remove the folder with a `node -e` one-liner); `prepack` runs `build:lib`; `postpack` removes `lib`. `files` becomes: `bin`, `lib`, `man`, `src`, `schema`, `examples`, `skills`, `integrations`, `docs/**/*.md`, `tools/squad`, `!tools/squad/tasks`, `index.html`, `vite.config.ts`, `tsconfig.json`, `CHANGELOG.md`. `scripts` leaves the list. `/lib/` goes in .gitignore.
3. New bin/ts-script.js: `tsScript(pkgRoot, name)` returns the node arguments that run the CLI script `name` (no extension): `[<pkgRoot>/lib/cli/<name>.js]` when `pkgRoot` has a `node_modules` folder among its parents, else `['--experimental-strip-types', '--no-warnings', <pkgRoot>/src/cli/<name>.ts]`. Export also `isInstalled(pkgRoot)`, the test it uses: a path segment equal to `node_modules`, with `/` or `\`. Use it in bin/commands.js and in the two places of bin/flow-tower.js that start a script.
4. src/core/trace-job.ts and any other file under src/cli, src/server, src/core and src/report that Node loads: a relative import of a value has its `.ts` extension, or the compiled file cannot find it. Only `trace-job.ts` line 2 was found.
5. tests/ts-script.test.ts: the arguments for a checkout and for an installed copy (POSIX and Windows paths), a folder named `my_node_modules` that is not an installed copy; and that no file under those four folders of src imports a value from a relative path without an extension (read the files; `import type` is allowed).

Files: package.json, tsconfig.lib.json+, .gitignore, bin/ts-script.js+, bin/commands.js, bin/flow-tower.js, src/core/trace-job.ts, tests/ts-script.test.ts+
