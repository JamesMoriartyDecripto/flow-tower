import { describe, expect, it } from 'vitest';
import { spaceKey } from '../src/app/trace/keys';

const press = (code: string, mods: { shift?: boolean; ctrl?: boolean; alt?: boolean; meta?: boolean } = {}) => ({
  code,
  shiftKey: !!mods.shift,
  ctrlKey: !!mods.ctrl,
  altKey: !!mods.alt,
  metaKey: !!mods.meta,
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
