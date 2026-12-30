import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** One line for each reason the release tag cannot be published as the package version. `published` is the list of versions already on npm. */
export function releaseProblems({ tag, version, lockVersion, changelog, published }) {
  const problems = [];
  if (tag !== `v${version}`) problems.push(`tag ${tag} is not v${version} (package.json)`);
  if (lockVersion !== version) problems.push(`package-lock.json says ${lockVersion}, package.json says ${version}`);
  const dated = changelog.split('\n').some((line) => /^## \[([^\]]+)\] - \d{4}-\d{2}-\d{2}$/.exec(line)?.[1] === version);
  if (!dated) problems.push(`CHANGELOG.md has no dated section "## [${version}] - YYYY-MM-DD"`);
  if (published.includes(version)) problems.push(`${version} is already on npm`);
  return problems;
}

function main() {
  const tag = process.argv[2];
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const listed = execFileSync('npm', ['view', pkg.name, 'versions', '--json'], { cwd: ROOT, encoding: 'utf8' });
  const problems = releaseProblems({
    tag,
    version: pkg.version,
    lockVersion: lock.version,
    changelog,
    published: [JSON.parse(listed)].flat(),
  });
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else console.log(`ok    release ${tag} is ${pkg.version}, not on npm yet`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
