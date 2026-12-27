import { describe, expect, it } from 'vitest';
import { axis, duration } from '../src/app/trace/time';

describe('duration', () => {
  it('keeps seconds under a minute', () => {
    expect(duration(59.4e3)).toBe('59 s');
  });

  it('shows 59.6 seconds as one minute, not 60 seconds', () => {
    expect(duration(59.6e3)).toBe('1 min');
  });

  it('keeps minutes under an hour', () => {
    expect(duration(59.4 * 60e3)).toBe('59 min');
  });

  it('shows 59.6 minutes as one hour, not 60 minutes', () => {
    expect(duration(59.6 * 60e3)).toBe('1.0 h');
  });
});

describe('axis', () => {
  it('maps two events that start and end at the same instant to 0, and back', () => {
    const t = 1_000;
    const a = axis([{ start: t, end: t }, { start: t, end: t }]);
    expect(a.x(t)).toBe(0);
    expect(a.t(0)).toBe(t);
    expect(a.t(1)).toBe(t);
  });
});
