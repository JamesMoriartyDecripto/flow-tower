import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { installSkills, skillsBehind, skillTexts } from '../bin/skills.js';

const PKG_ROOT = resolve('.');
const SKILLS = resolve('skills');
const folder = mkdtempSync(join(tmpdir(), 'flow-tower-skills-'));
const home = mkdtempSync(join(tmpdir(), 'flow-tower-home-'));
const copies: string[] = [];
afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
  for (const copy of copies) rmSync(copy, { recursive: true, force: true });
});

/** A second copy of the package at a folder whose name has a space, holding what skillTexts reads. */
function otherCopy(prefix = 'flow tower copy-') {
  const root = mkdtempSync(join(tmpdir(), prefix));
  copies.push(root);
  cpSync(SKILLS, join(root, 'skills'), { recursive: true });
  mkdirSync(join(root, 'docs'));
  writeFileSync(join(root, 'docs', 'generate-a-tower.md'), readFileSync(resolve('docs', 'generate-a-tower.md'), 'utf8'));
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'bin', 'flow-tower.js'), '');
  return root;
}

describe('skills module', () => {
  it('installs every file with the text skillTexts gives it', () => {
    const texts = skillTexts(PKG_ROOT);
    const skillFolders = installSkills({ pkgRoot: PKG_ROOT, folder });
    expect(skillFolders.map((f) => relative(folder, f))).toEqual([
      'flow-tower', 'flow-tower-costs', 'flow-tower-use-example', 'flow-tower-contribute', 'flow-tower-my-library',
      'flow-tower-command-center', 'flow-tower-satellite', 'flow-tower-report', 'flow-tower-optimize', 'flow-tower-trace', 'flow-tower-squad',
    ]);
    for (const [key, text] of texts) {
      expect(readFileSync(join(folder, key), 'utf8')).toBe(text);
    }
  });

  it('keys every file with forward slashes and links SKILL.md to procedure.md', () => {
    const texts = skillTexts(PKG_ROOT);
    for (const key of texts.keys()) expect(key).not.toContain('\\');
    expect(texts.get('flow-tower/SKILL.md')).toContain('](procedure.md)');
  });

  it('keeps the mode of a runnable file', () => {
    installSkills({ pkgRoot: PKG_ROOT, folder });
    const mode = (path: string) => statSync(path).mode & 0o777;
    expect(mode(join(folder, 'flow-tower-costs', 'models.mjs'))).toBe(mode(join(SKILLS, 'flow-tower-costs', 'models.mjs')));
  });

  it('has a text for every folder of skills/', () => {
    const keys = [...skillTexts(PKG_ROOT).keys()];
    for (const name of readdirSync(SKILLS)) {
      expect(keys.some((k) => k.startsWith(`${name}/`))).toBe(true);
    }
  });

  it('fills the CLI placeholder in every text', () => {
    for (const text of skillTexts(PKG_ROOT).values()) {
      expect(text).not.toContain('{{FLOW_TOWER_CLI}}');
    }
  });

  it('has nothing behind right after a fresh install', () => {
    const userHome = mkdtempSync(join(home, 'fresh-'));
    installSkills({ pkgRoot: PKG_ROOT, folder: join(userHome, '.claude', 'skills') });
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([]);
  });

  it('names the installed skill whose file was changed, and the skill that is not installed', () => {
    const userHome = mkdtempSync(join(home, 'stale-'));
    const claude = join(userHome, '.claude', 'skills');
    installSkills({ pkgRoot: PKG_ROOT, folder: claude });
    writeFileSync(join(claude, 'flow-tower', 'SKILL.md'), 'edited');
    rmSync(join(claude, 'flow-tower-trace'), { recursive: true });
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([
      { target: 'claude', folder: claude, changed: ['flow-tower'], missing: ['flow-tower-trace'] },
    ]);
  });

  it('leaves out a folder that has no Flow Tower skill', () => {
    const userHome = mkdtempSync(join(home, 'other-'));
    mkdirSync(join(userHome, '.pi', 'agent', 'skills', 'something-else'), { recursive: true });
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([]);
  });

  it('lists a folder shared by two targets once, under the first target', () => {
    const userHome = mkdtempSync(join(home, 'shared-'));
    const shared = join(userHome, '.agents', 'skills');
    installSkills({ pkgRoot: PKG_ROOT, folder: shared });
    writeFileSync(join(shared, 'flow-tower', 'SKILL.md'), 'edited');
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([
      { target: 'codex', folder: shared, changed: ['flow-tower'], missing: [] },
    ]);
  });

  it('keeps the package text of a file in a sub-folder', () => {
    const texts = skillTexts(PKG_ROOT);
    expect(existsSync(join(SKILLS, 'flow-tower-costs', 'models.mjs'))).toBe(true);
    expect(texts.get('flow-tower-costs/models.mjs')).toBe(readFileSync(join(SKILLS, 'flow-tower-costs', 'models.mjs'), 'utf8'));
  });

  it('does not count skills installed from another copy with the same texts as behind', () => {
    const root = otherCopy();
    const userHome = mkdtempSync(join(home, 'copy-same-'));
    installSkills({ pkgRoot: root, folder: join(userHome, '.claude', 'skills') });
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([]);
  });

  it('names only the skill edited in another copy as behind', () => {
    const root = otherCopy();
    const userHome = mkdtempSync(join(home, 'copy-edit-'));
    const claude = join(userHome, '.claude', 'skills');
    installSkills({ pkgRoot: root, folder: claude });
    writeFileSync(join(claude, 'flow-tower-trace', 'SKILL.md'), 'edited');
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([
      { target: 'claude', folder: claude, changed: ['flow-tower-trace'], missing: [] },
    ]);
  });

  it('writes the CLI path of a copy in a folder with a space single-quoted into the installed skill', () => {
    const root = otherCopy();
    expect(skillTexts(root).get('flow-tower/SKILL.md')).toContain(`node '${root}/bin/flow-tower.js'`);
  });

  it('names nothing for the same version under any pair of roots, with and without a space', () => {
    const roots = [otherCopy('flow-tower-plain-'), otherCopy()];
    for (const from of roots) {
      for (const to of roots) {
        const userHome = mkdtempSync(join(home, 'pair-'));
        installSkills({ pkgRoot: from, folder: join(userHome, '.claude', 'skills') });
        expect(skillsBehind({ pkgRoot: to, home: userHome })).toEqual([]);
      }
    }
  });

  it('names the skill that holds the raw path with a space, since its commands do not run', () => {
    const root = otherCopy();
    const userHome = mkdtempSync(join(home, 'raw-'));
    const claude = join(userHome, '.claude', 'skills');
    installSkills({ pkgRoot: root, folder: claude });
    const raw = skillTexts(root).get('flow-tower/SKILL.md')?.replace(`'${root}/bin/flow-tower.js'`, `${root}/bin/flow-tower.js`);
    writeFileSync(join(claude, 'flow-tower', 'SKILL.md'), raw ?? '');
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([
      { target: 'claude', folder: claude, changed: ['flow-tower'], missing: [] },
    ]);
  });

  it('names every skill as behind once the other copy is removed', () => {
    const root = otherCopy();
    const userHome = mkdtempSync(join(home, 'copy-gone-'));
    const claude = join(userHome, '.claude', 'skills');
    installSkills({ pkgRoot: root, folder: claude });
    rmSync(root, { recursive: true, force: true });
    expect(skillsBehind({ pkgRoot: PKG_ROOT, home: userHome })).toEqual([
      {
        target: 'claude', folder: claude, missing: [],
        changed: ['flow-tower', 'flow-tower-costs', 'flow-tower-use-example', 'flow-tower-contribute', 'flow-tower-my-library',
          'flow-tower-command-center', 'flow-tower-satellite', 'flow-tower-report', 'flow-tower-optimize', 'flow-tower-trace', 'flow-tower-squad'],
      },
    ]);
  });

  it('quotes the CLI path with a space in every text, including the commands of the procedure', () => {
    const root = otherCopy();
    const texts = skillTexts(root);
    for (const text of texts.values()) {
      expect(text).not.toContain(`node ${root}/bin/flow-tower.js`);
    }
    const procedure = texts.get('flow-tower/procedure.md') ?? '';
    expect(procedure).toContain(`node '${root}/bin/flow-tower.js' validate <tower-file> --json`);
    expect(procedure).toContain(`node '${root}/bin/flow-tower.js' audit <tower-file>`);
  });

  it('writes the CLI path of a copy in a folder without a space unquoted into the procedure', () => {
    const root = otherCopy('flow-tower-plain-');
    const procedure = skillTexts(root).get('flow-tower/procedure.md') ?? '';
    expect(procedure).toContain(`node ${root}/bin/flow-tower.js validate <tower-file> --json`);
    expect(procedure).not.toContain(`'${root}`);
  });
});
