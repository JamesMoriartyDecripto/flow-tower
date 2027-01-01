/**
 * The skills shipped in skills/ and the text install-skill writes for each of their files. Plain JS so
 * bin/flow-tower.js and the tests can both load it without a second Node.
 */
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { shellPath } from './cli-name.js';

const PLACEHOLDER = '{{FLOW_TOWER_CLI}}';
const FLOW_TOWER_SKILL = 'flow-tower/SKILL.md';

// Agent Skills folders (SKILL.md standard, agentskills.io), verified against each harness's docs.
// user = under $HOME, project = under the current directory.
export const SKILL_TARGETS = {
  claude: { user: ['.claude', 'skills'], project: ['.claude', 'skills'], note: 'ask Claude Code: "map this agent system into a flow tower"' },
  codex: { user: ['.agents', 'skills'], project: ['.agents', 'skills'], note: 'restart Codex, then ask "map this agent system into a flow tower" or mention $flow-tower' },
  pi: { user: ['.pi', 'agent', 'skills'], project: ['.pi', 'skills'], note: 'restart Pi (project skills load once the project is trusted), then ask "map this agent system into a flow tower"' },
  hermes: { user: ['.hermes', 'skills'], project: ['.hermes', 'skills'], note: 'project skills need a git repo and "hermes skills trust"; then ask Hermes "map this agent system into a flow tower" or use /flow-tower' },
  cursor: { user: ['.cursor', 'skills'], project: ['.cursor', 'skills'], note: 'ask the Cursor agent: "map this agent system into a flow tower"' },
  agents: { user: ['.agents', 'skills'], project: ['.agents', 'skills'], note: 'shared .agents/skills folder, read by Codex, Pi, Cursor and other Agent Skills clients (Hermes: project only)' },
};

// Installed next to flow-tower, in this order: their `../flow-tower/...` links then resolve as is.
const OTHER_SKILLS = ['flow-tower-costs', 'flow-tower-use-example', 'flow-tower-contribute', 'flow-tower-my-library', 'flow-tower-command-center', 'flow-tower-satellite', 'flow-tower-report', 'flow-tower-optimize', 'flow-tower-trace', 'flow-tower-squad'];
const SKILL_NAMES = ['flow-tower', ...OTHER_SKILLS];

/**
 * Rewrites the links of an installed skill so they keep working outside this repo.
 * `../flow-tower/...` points at the sibling skill, which install-skill copies next to this one: it stays.
 * `../../<path>` (docs/…, examples/…) only exists in the checkout, which is not shipped: point at it
 * absolutely, keeping any `#anchor`.
 */
function absolutizeOutboundLinks(md, root) {
  return md.replace(/\]\(\.\.\/\.\.\/([^)\s]+)\)/g, (_, rel) => `](${join(root, rel)})`);
}

/**
 * docs/generate-a-tower.md read from `pkgRoot`, with the checkout path of `namedRoot` filled in and relative links
 * made absolute for it.
 */
export function procedure(pkgRoot, namedRoot = pkgRoot) {
  const docs = join(namedRoot, 'docs');
  const cli = shellPath(join(namedRoot, 'bin', 'flow-tower.js'));
  return readFileSync(join(pkgRoot, 'docs', 'generate-a-tower.md'), 'utf8')
    .replaceAll('<flow-tower>/bin/flow-tower.js', cli)
    .replaceAll('<flow-tower>/', `${namedRoot}/`)
    // Once the path is filled in, "where `<flow-tower>` is the absolute path" would read as a
    // placeholder to fill again: say which checkout the commands use instead.
    .replace(/Commands below are written as `node [^`]*`, where `[^`]*` is the absolute path of a flow-tower checkout\./, () => `Commands below use this checkout: node ${cli}.`)
    .replace(/\]\((?!https?:|#|\/)([^)\s]+)\)/g, (_, rel) => `](${resolve(docs, rel)})`);
}

function installedText(key, text, root, cli) {
  if (key === FLOW_TOWER_SKILL) {
    return text
      .replaceAll(PLACEHOLDER, cli)
      .replaceAll('](../../docs/generate-a-tower.md)', '](procedure.md)');
  }
  const topLevelMd = key.endsWith('.md') && key.split('/').length === 2;
  if (topLevelMd && !key.startsWith('flow-tower/')) return absolutizeOutboundLinks(text.replaceAll(PLACEHOLDER, cli), root);
  return text;
}

/**
 * Every file of the eleven skills, keyed by its path under skills/ (`flow-tower/SKILL.md`, `flow-tower/procedure.md`,
 * ...), with the final text install-skill writes for it. The files are read from `pkgRoot`; every path written into
 * them is the one of `namedRoot`. Files in sub-folders keep their package text.
 */
export function skillTexts(pkgRoot, { namedRoot = pkgRoot } = {}) {
  const skillsDir = join(pkgRoot, 'skills');
  // The absolute CLI path baked into the installed skill runs without flow-tower on PATH,
  // and the procedure ships next to it so its links work outside the repo.
  const cli = `node ${shellPath(join(namedRoot, 'bin', 'flow-tower.js'))}`;
  const texts = new Map();
  for (const entry of readdirSync(skillsDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const key = relative(skillsDir, join(entry.parentPath, entry.name)).split(sep).join('/');
    texts.set(key, installedText(key, readFileSync(join(skillsDir, key), 'utf8'), namedRoot, cli));
  }
  const reference = join(namedRoot, 'skills', 'flow-tower', 'reference.md');
  texts.set('flow-tower/procedure.md', procedure(pkgRoot, namedRoot).replaceAll(`](${reference})`, '](reference.md)'));
  return texts;
}

/** Writes every skill file into `folder` and returns the skill folders, flow-tower first. */
export function installSkills({ pkgRoot, folder }) {
  for (const [key, text] of skillTexts(pkgRoot)) {
    const file = join(folder, key);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    const source = join(pkgRoot, 'skills', key);
    if (existsSync(source)) chmodSync(file, statSync(source).mode & 0o777);
  }
  return SKILL_NAMES.map((name) => join(folder, name));
}

function fileDiffers(file, text) {
  return !existsSync(file) || readFileSync(file, 'utf8') !== text;
}

// The CLI path an installed skill names: double-quoted, single-quoted (with `'\''` for a `'`), or raw as older versions wrote it.
const NAMED_CLI = /node (?:"([^"\n]+)[\\/]bin[\\/]flow-tower\.js"|'((?:[^'\n]|'\\'')+)[\\/]bin[\\/]flow-tower\.js'|([^\n]+?)[\\/]bin[\\/]flow-tower\.js)/;

function installedRoot(folder, name) {
  const file = join(folder, name, 'SKILL.md');
  if (!existsSync(file)) return undefined;
  const [, double, single, raw] = NAMED_CLI.exec(readFileSync(file, 'utf8')) ?? [];
  return double ?? single?.replaceAll("'\\''", "'") ?? raw;
}

/**
 * The user folders where a Flow Tower skill is installed and some skill is behind: per folder, the target that names
 * it first in SKILL_TARGETS, the installed skills with a file that differs from the package or is missing, and the
 * skills not installed. A folder shared by two targets is listed once.
 */
export function skillsBehind({ pkgRoot, home }) {
  const texts = skillTexts(pkgRoot);
  const textsOfRoot = new Map();
  // The texts a skill is compared with: those of the other copy it names when that copy still exists.
  const expectedFor = (named) => {
    if (!named || named === pkgRoot || !existsSync(join(named, 'bin', 'flow-tower.js'))) return texts;
    if (!textsOfRoot.has(named)) textsOfRoot.set(named, skillTexts(pkgRoot, { namedRoot: named }));
    return textsOfRoot.get(named);
  };
  const folders = new Map();
  for (const [target, spec] of Object.entries(SKILL_TARGETS)) {
    const folder = join(home, ...spec.user);
    if (!folders.has(folder)) folders.set(folder, target);
  }
  const behind = [];
  for (const [folder, target] of folders) {
    const installed = SKILL_NAMES.filter((name) => existsSync(join(folder, name)));
    if (installed.length === 0) continue;
    const changed = installed.filter((name) => {
      const expected = expectedFor(installedRoot(folder, name));
      return [...expected].some(([key, text]) => key.startsWith(`${name}/`) && fileDiffers(join(folder, key), text));
    });
    const missing = SKILL_NAMES.filter((name) => !installed.includes(name));
    if (changed.length || missing.length) behind.push({ target, folder, changed, missing });
  }
  return behind;
}
