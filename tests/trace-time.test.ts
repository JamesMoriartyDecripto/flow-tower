import { describe, expect, it } from 'vitest';
import { axis, clock, duration } from '../src/app/trace/time';

describe('clock', () => {
  const times = [
    new Date(2024, 2, 5, 9, 7).getTime(),
    new Date(2024, 11, 31, 23, 59).getTime(),
    new Date(2025, 6, 14, 0, 5).getTime(),
  ];
  const dayOpts = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } as const;
  const timeOpts = { hour: '2-digit', minute: '2-digit' } as const;

  it('shows the day and the time when there is no previous tick', () => {
    for (const t of times) {
      expect(clock(t)).toBe(new Date(t).toLocaleString('en-GB', dayOpts));
    }
  });

  it('shows only the time when the previous tick is the same day', () => {
    for (const t of times) {
      expect(clock(t, t - 60e3)).toBe(new Date(t).toLocaleString('en-GB', timeOpts));
    }
  });

  it('shows the day and the time when the previous tick is the day before', () => {
    const midnight = new Date(2025, 6, 14, 0, 0).getTime();
    expect(clock(midnight, midnight - 60e3)).toBe(new Date(midnight).toLocaleString('en-GB', dayOpts));
  });
});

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
