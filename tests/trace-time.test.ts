import { describe, expect, it } from 'vitest';
import { axis, clock } from '../src/app/trace/time';

const MIN = 60e3;
const DAY = 24 * 36e5;

describe('axis', () => {
  it('maps every time to 0 and 0 back to the instant when all events start and end at one instant', () => {
    const time = axis([{ start: 5 * MIN, end: 5 * MIN }], true);
    expect(time.x(5 * MIN)).toBe(0);
    expect(time.x(0)).toBe(0);
    expect(time.t(0)).toBe(5 * MIN);
  });
});

describe('clock', () => {
  const noon = new Date(2024, 0, 15, 12, 0).getTime();

  it('shows the day on the first tick', () => {
    expect(clock(noon)).toContain('Jan');
  });

  it('leaves the day out when it is the same as the tick before', () => {
    expect(clock(noon, noon - 60e3)).not.toContain('Jan');
  });

  it('shows the day again when it changes from the tick before', () => {
    expect(clock(noon, noon - 2 * DAY)).toContain('Jan');
  });
});
