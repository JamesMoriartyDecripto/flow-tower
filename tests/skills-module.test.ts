import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { installSkills, skillTexts } from '../bin/skills.js';

const PKG_ROOT = resolve('.');
const SKILLS = resolve('skills');
const folder = mkdtempSync(join(tmpdir(), 'flow-tower-skills-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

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

  it('keeps the package text of a file in a sub-folder', () => {
    const texts = skillTexts(PKG_ROOT);
    expect(existsSync(join(SKILLS, 'flow-tower-costs', 'models.mjs'))).toBe(true);
    expect(texts.get('flow-tower-costs/models.mjs')).toBe(readFileSync(join(SKILLS, 'flow-tower-costs', 'models.mjs'), 'utf8'));
  });
});
