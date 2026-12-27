import { describe, expect, it } from 'vitest';
import { DEFAULT_SHARES, frameBounds, frameVars, framesOf, sharesFrom, useFrames } from '../src/app/trace/frames';

const win = { w: 1000, h: 800 };

describe('trace frames', () => {
  it('shrinks both frames with Z, and restores both when they are already shrunk', () => {
    const shrunk = () => useFrames.getState().shrunk;
    useFrames.getState().toggleBoth();
    expect(shrunk()).toEqual({ details: true, time: true });
    useFrames.getState().toggleBoth();
    expect(shrunk()).toEqual({ details: false, time: false });
  });

  it('shrinks the other frame when only one is shrunk', () => {
    useFrames.getState().setShrunk('time', true);
    useFrames.getState().toggleBoth();
    expect(useFrames.getState().shrunk).toEqual({ details: true, time: true });
    useFrames.getState().toggleBoth();
    expect(useFrames.getState().shrunk).toEqual({ details: false, time: false });
  });

  it('keeps a share that fits between the smallest and largest size', () => {
    expect(framesOf(win, { details: 0.3, time: 0.4 })).toEqual({ details: 0.3, time: 0.4 });
  });

  it('raises a details share so the panel is never narrower than 200px', () => {
    expect(framesOf(win, { details: 0.05, time: 0.4 }).details).toBe(0.2);
  });

  it('caps a details share at half the window', () => {
    expect(framesOf(win, { details: 0.9, time: 0.4 }).details).toBe(0.5);
  });

  it('raises a time bar share so the bar is never shorter than 122px', () => {
    expect(framesOf(win, { details: 0.2, time: 0.05 }).time).toBeCloseTo(122 / 800);
  });

  it('caps a time bar share at 60% of the window height', () => {
    expect(framesOf(win, { details: 0.2, time: 0.9 }).time).toBe(0.6);
  });

  it('gives the frame bounds in pixels of this window', () => {
    expect(frameBounds(win)).toEqual({ details: [200, 500], time: [122, 480] });
  });

  it('sizes the frames with the viewport variables and the smallest size', () => {
    expect(frameVars({ details: 0.25, time: 0.4 })).toEqual({
      '--frame-details': 'max(200px, calc(25 * var(--vw)))',
      '--frame-time': 'max(122px, calc(40 * var(--vh)))',
    });
  });

  it('starts from the usual shares', () => {
    expect(framesOf(win, DEFAULT_SHARES)).toEqual(DEFAULT_SHARES);
  });

  it('reads saved shares back as they were written', () => {
    expect(sharesFrom('{"details":0.3,"time":0.45}')).toEqual({ details: 0.3, time: 0.45 });
  });

  it('gives the usual shares for text that is not JSON', () => {
    expect(sharesFrom('{"details":0.3,')).toEqual(DEFAULT_SHARES);
  });

  it('gives the usual shares when a field is missing', () => {
    expect(sharesFrom('{"details":0.3}')).toEqual(DEFAULT_SHARES);
  });

  it('gives the usual shares when a share is a string, not a number', () => {
    expect(sharesFrom('{"details":"0.3","time":0.45}')).toEqual(DEFAULT_SHARES);
  });

  it('gives the usual shares when nothing is saved', () => {
    expect(sharesFrom(null)).toEqual(DEFAULT_SHARES);
  });
});
