import { describe, expect, it } from 'vitest';
import { spaceKey, traceKey } from '../src/app/trace/keys';

const press = (code: string, mods: { shift?: boolean; ctrl?: boolean; alt?: boolean; meta?: boolean } = {}) => ({
  code,
  shiftKey: !!mods.shift,
  ctrlKey: !!mods.ctrl,
  altKey: !!mods.alt,
  metaKey: !!mods.meta,
});

const key = (k: string, mods: { ctrl?: boolean; alt?: boolean; meta?: boolean } = {}) => ({
  key: k,
  ctrlKey: !!mods.ctrl,
  altKey: !!mods.alt,
  metaKey: !!mods.meta,
});

describe('trace and analysis keys', () => {
  it('maps each key to its action', () => {
    expect(traceKey(key('ArrowLeft'))).toBe('prevEvent');
    expect(traceKey(key('ArrowRight'))).toBe('nextEvent');
    expect(traceKey(key('ArrowUp'))).toBe('prevPhase');
    expect(traceKey(key('ArrowDown'))).toBe('nextPhase');
    expect(traceKey(key(' '))).toBe('replay');
    expect(traceKey(key('Home'))).toBe('whole');
    expect(traceKey(key('n'))).toBe('nextProblem');
    expect(traceKey(key('i'))).toBe('rangeStart');
    expect(traceKey(key('o'))).toBe('rangeEnd');
    expect(traceKey(key('f'))).toBe('phaseOnly');
    expect(traceKey(key('/'))).toBe('search');
    expect(traceKey(key('Escape'))).toBe('back');
  });

  it('reads letters in any case', () => {
    expect(traceKey(key('N'))).toBe('nextProblem');
    expect(traceKey(key('F'))).toBe('phaseOnly');
  });

  it('refuses every key with Ctrl, Alt or Meta, so browser shortcuts keep working', () => {
    for (const mods of [{ ctrl: true }, { alt: true }, { meta: true }]) {
      expect(traceKey(key('ArrowLeft', mods))).toBeUndefined();
      expect(traceKey(key('n', mods))).toBeUndefined();
      expect(traceKey(key(' ', mods))).toBeUndefined();
      expect(traceKey(key('Escape', mods))).toBeUndefined();
    }
  });

  it('maps Z to shrinking the frames', () => {
    expect(traceKey(key('z'))).toBe('shrink');
    expect(traceKey(key('Z'))).toBe('shrink');
  });

  it('refuses keys that have no trace action', () => {
    expect(traceKey(key('q'))).toBeUndefined();
    expect(traceKey(key('Enter'))).toBeUndefined();
  });
});

describe('workspace keys (Shift+1 to Shift+3)', () => {
  it('opens Tower, Trace and Analysis from Shift+1, Shift+2 and Shift+3', () => {
    expect(spaceKey(press('Digit1', { shift: true }))).toBe('tower');
    expect(spaceKey(press('Digit2', { shift: true }))).toBe('trace');
    expect(spaceKey(press('Digit3', { shift: true }))).toBe('analysis');
  });

  it('refuses the same digit with Ctrl, Alt or Meta, and accepts it with Shift alone', () => {
    expect(spaceKey(press('Digit2', { shift: true, ctrl: true }))).toBeUndefined();
    expect(spaceKey(press('Digit2', { shift: true, alt: true }))).toBeUndefined();
    expect(spaceKey(press('Digit2', { shift: true, meta: true }))).toBeUndefined();
    expect(spaceKey(press('Digit2', { shift: true }))).toBe('trace');
  });

  it('refuses a digit without Shift', () => {
    expect(spaceKey(press('Digit1'))).toBeUndefined();
  });

  it('refuses other keys, and Shift+4 (no fourth workspace)', () => {
    expect(spaceKey(press('KeyA', { shift: true }))).toBeUndefined();
    expect(spaceKey(press('Digit4', { shift: true }))).toBeUndefined();
  });
});
