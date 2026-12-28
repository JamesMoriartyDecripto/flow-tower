import { describe, expect, it } from 'vitest';
import { count, dollars } from '../src/core/numbers';

describe('dollars', () => {
  it('shows amounts from 0.1 up with two decimals', () => {
    expect(dollars(1.05)).toBe('$1.05');
    expect(dollars(0.5)).toBe('$0.50');
    expect(dollars(0.1)).toBe('$0.10');
    expect(dollars(1)).toBe('$1.00');
    expect(dollars(1.234)).toBe('$1.23');
  });

  it('puts a comma between thousands', () => {
    expect(dollars(1234.5)).toBe('$1,234.50');
    expect(dollars(999.999)).toBe('$1,000.00');
  });

  it('shows zero with two decimals', () => {
    expect(dollars(0)).toBe('$0.00');
  });

  it('shows an amount under 0.1 with four decimals', () => {
    expect(dollars(0.0136)).toBe('$0.0136');
    expect(dollars(0.067)).toBe('$0.0670');
    expect(dollars(0.000001)).toBe('$0.0000');
  });

  it('rounds an amount that reaches 0.1 at four decimals to two', () => {
    expect(dollars(0.09999)).toBe('$0.10');
  });
});

describe('count', () => {
  it('shows a whole number with a comma between thousands', () => {
    expect(count(999)).toBe('999');
    expect(count(12345)).toBe('12,345');
  });
});
