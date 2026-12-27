import { describe, expect, it } from 'vitest';
import { clock } from '../src/app/trace/time';

const DAY = 24 * 36e5;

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
