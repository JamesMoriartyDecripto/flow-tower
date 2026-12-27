import { describe, expect, it } from 'vitest';
import { readScale } from '../src/app/readScale';

describe('readScale', () => {
  it('grows the text by the chosen size over the size in use', () => {
    expect(readScale(1, 0.7)).toBeCloseTo(1 / 0.7);
  });

  it('keeps the text at 1 when the chosen size equals the size in use', () => {
    expect(readScale(1, 1)).toBe(1);
  });

  it('never shrinks the text below 1', () => {
    expect(readScale(0.8, 1)).toBe(1);
  });
});
