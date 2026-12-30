# 11 05: the release publishes the package

Rules: English only; edit only the files named below; plain JavaScript in scripts; no new comment.
Read .github/workflows/ci.yml, .github/workflows/pages.yml, package.json, CHANGELOG.md lines 1-25, scripts/check-pack.js.
Verify: `run typecheck`, `run test tests/check-release.test.ts`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#11): every GitHub release is on npm with the same number, and nobody stores an npm token.

1. scripts/check-release.js `<tag>`: exits with 1 and one line for each problem of `releaseProblems({ tag, version, lockVersion, changelog, published })`, a pure exported function: the tag is not `v` and the version of package.json; package-lock.json has another version; CHANGELOG.md has no dated section `## [<version>] - YYYY-MM-DD`; the version is in `published`. The script reads the published versions with `npm view flow-tower versions --json`; when that fails it stops with an error, it never treats a failure as "not published".
2. .github/workflows/npm.yml: starts on `release: types: [published]`, and does nothing for a prerelease. One job on ubuntu-latest in the environment `npm`, 15 minutes at most, permissions `contents: read` and `id-token: write` only, one run at a time per tag. Steps: checkout of the release's tag; setup-node with Node 24, the npm registry and no cache; `npm install -g npm@11.21.3` (trusted publishing needs 11.5.1, `npm stage` a later one); `npm ci`; `node scripts/check-release.js "$TAG"` with the tag passed through `env`, never written inside the script line; `npm run check:pack`; `npm stage publish --access public`. No secret and no token is named anywhere in the file.
3. tests/check-release.test.ts: each problem alone, all right, and the last two together. Read npm.yml as YAML and check: no `secrets.`, the two permissions and nothing else, `npm stage publish` and not `npm publish`, no `${{` inside a `run`.

Files: scripts/check-release.js+, .github/workflows/npm.yml+, tests/check-release.test.ts+
