import { describe, expect, it } from 'vitest';
import { compact, DEFAULT_SHARES, frameBounds, frameVars, framesOf, sharesFrom, useFrames } from '../src/app/trace/frames';

const win = { w: 1000, h: 800 };

describe('trace frames', () => {
  it('keeps the Analysis time bar at 30% of a window under 700px high, and not from 700px', () => {
    for (const h of [548, 699]) {
      expect(framesOf({ w: 1000, h }, DEFAULT_SHARES, {}, true).time).toBe(0.3);
      expect(frameBounds({ w: 1000, h }, DEFAULT_SHARES, {}, true).time[1]).toBeCloseTo(0.3 * h);
    }
    expect(framesOf({ w: 1000, h: 700 }, DEFAULT_SHARES, {}, true).time).toBe(DEFAULT_SHARES.time);
    expect(frameBounds({ w: 1000, h: 700 }, DEFAULT_SHARES, {}, true).time[1]).toBeCloseTo(0.6 * 700);
  });

  it('keeps the Trace time bar at up to 60% of the window height at every height', () => {
    for (const h of [548, 699, 700]) {
      expect(framesOf({ w: 1000, h }, DEFAULT_SHARES).time).toBe(DEFAULT_SHARES.time);
      expect(frameBounds({ w: 1000, h }, DEFAULT_SHARES).time[1]).toBeCloseTo(0.6 * h);
    }
  });

  it('is compact under 900px of width and under 520px of height, and not at the limits', () => {
    expect(compact({ w: 899, h: 800 })).toBe(true);
    expect(compact({ w: 900, h: 800 })).toBe(false);
    expect(compact({ w: 1000, h: 519 })).toBe(true);
    expect(compact({ w: 1000, h: 520 })).toBe(false);
  });

  it('keeps one frame open at a time in a compact window, and shrinks the details when it goes compact', () => {
    const { setCompact, setShrunk } = useFrames.getState();
    setCompact(true);
    expect(useFrames.getState().shrunk.details).toBe(true);
    setShrunk('details', false);
    expect(useFrames.getState().shrunk).toEqual({ details: false, time: true, feed: true });
    setShrunk('time', false);
    expect(useFrames.getState().shrunk).toEqual({ details: true, time: false, feed: true });
    useFrames.getState().toggleBoth();
    expect(useFrames.getState().shrunk).toEqual({ details: true, time: true, feed: true });
    useFrames.getState().toggleBoth();
    expect(useFrames.getState().shrunk).toEqual({ details: true, time: false, feed: true });
    setCompact(false);
  });

  it('keeps one of three frames open at a time in a compact window', () => {
    const { setCompact, setShrunk } = useFrames.getState();
    setCompact(true);
    setShrunk('feed', false);
    expect(useFrames.getState().shrunk).toEqual({ details: true, time: true, feed: false });
    setShrunk('time', false);
    expect(useFrames.getState().shrunk).toEqual({ details: true, time: false, feed: true });
    setCompact(false);
  });

  it('opens a frame without shrinking the other in a window that is not compact', () => {
    const { setShrunk, setCompact } = useFrames.getState();
    setCompact(false);
    setShrunk('details', false);
    setShrunk('time', false);
    setShrunk('feed', false);
    expect(useFrames.getState().shrunk).toEqual({ details: false, time: false, feed: false });
  });

  it('shrinks all three frames with Z, and restores all three when they are already shrunk', () => {
    const shrunk = () => useFrames.getState().shrunk;
    useFrames.getState().toggleBoth();
    expect(shrunk()).toEqual({ details: true, time: true, feed: true });
    useFrames.getState().toggleBoth();
    expect(shrunk()).toEqual({ details: false, time: false, feed: false });
  });

  it('shrinks the other frames when only one is shrunk', () => {
    useFrames.getState().setShrunk('time', true);
    useFrames.getState().toggleBoth();
    expect(useFrames.getState().shrunk).toEqual({ details: true, time: true, feed: true });
    useFrames.getState().toggleBoth();
    expect(useFrames.getState().shrunk).toEqual({ details: false, time: false, feed: false });
  });

  it('keeps a share that fits between the smallest and largest size', () => {
    expect(framesOf(win, { details: 0.3, time: 0.4, feed: 0.3 })).toEqual({ details: 0.3, time: 0.4, feed: 0.3 });
  });

  it('raises a feed share so the feed is never narrower than 240px', () => {
    expect(framesOf(win, { details: 0.2, time: 0.4, feed: 0.05 }).feed).toBe(0.24);
  });

  it('caps a feed share at 40% of the window width', () => {
    expect(framesOf(win, { details: 0.2, time: 0.4, feed: 0.9 }).feed).toBe(0.4);
  });

  it('gives the feed bounds in pixels of this window', () => {
    expect(frameBounds(win, DEFAULT_SHARES).feed).toEqual([240, 400]);
  });

  it('sizes the feed with the width variable and the smallest size', () => {
    expect(frameVars({ details: 0.25, time: 0.4, feed: 0.3 })['--frame-feed']).toBe('max(240px, calc(30 * var(--vw)))');
  });

  it('raises a details share so the panel is never narrower than 200px', () => {
    expect(framesOf(win, { details: 0.05, time: 0.4, feed: 0.24 }).details).toBe(0.2);
  });

  it('caps a details share at half the window', () => {
    expect(framesOf(win, { details: 0.9, time: 0.4, feed: 0.24 }).details).toBe(0.5);
  });

  it('raises a time bar share so the bar is never shorter than 122px', () => {
    expect(framesOf(win, { details: 0.2, time: 0.05, feed: 0.24 }).time).toBeCloseTo(122 / 800);
  });

  it('caps a time bar share at 60% of the window height', () => {
    expect(framesOf(win, { details: 0.2, time: 0.9, feed: 0.24 }).time).toBe(0.6);
  });

  it('gives the frame bounds in pixels of this window', () => {
    expect(frameBounds(win, DEFAULT_SHARES)).toEqual({ details: [200, 500], time: [122, 480], feed: [240, 400] });
  });

  it('sizes the frames with the viewport variables and the smallest size', () => {
    expect(frameVars({ details: 0.25, time: 0.4, feed: 0.3 })).toEqual({
      '--frame-details': 'max(200px, calc(25 * var(--vw)))',
      '--frame-time': 'max(122px, calc(40 * var(--vh)))',
      '--frame-feed': 'max(240px, calc(30 * var(--vw)))',
    });
  });

  it('leaves the tower a fifth of the window when details and feed are both open', () => {
    const shares = framesOf(win, { details: 0.6, time: 0.4, feed: 0.4 });
    expect(shares.details).toBe(0.5);
    expect(shares.feed).toBeCloseTo(0.3);
    expect(1 - shares.details - shares.feed).toBeCloseTo(0.2);
  });

  it('gives details its full limit when the feed is shrunk', () => {
    expect(framesOf(win, { details: 0.6, time: 0.4, feed: 0.4 }, { feed: true }).details).toBe(0.5);
  });

  it('cuts the feed first and never below its smallest size', () => {
    expect(framesOf(win, { details: 0.5, time: 0.4, feed: 0.4 }).feed).toBeCloseTo(0.3);
  });

  it('limits the details and the feed in frameBounds to leave a fifth of the window', () => {
    const sized = framesOf(win, { details: 0.5, time: 0.4, feed: 0.3 });
    expect(frameBounds(win, sized).details).toEqual([200, 500]);
    const [, feedMax] = frameBounds(win, { details: 0.5, time: 0.4, feed: 0.4 }).feed;
    expect(feedMax).toBeCloseTo(300);
  });

  it('starts from the usual shares', () => {
    expect(framesOf(win, DEFAULT_SHARES)).toEqual(DEFAULT_SHARES);
  });

  it('reads saved shares back as they were written', () => {
    expect(sharesFrom('{"details":0.3,"time":0.45,"feed":0.3}')).toEqual({ details: 0.3, time: 0.45, feed: 0.3 });
  });

  it('keeps the other saved shares and takes the usual feed share when none is saved', () => {
    expect(sharesFrom('{"details":0.3,"time":0.45}')).toEqual({ details: 0.3, time: 0.45, feed: DEFAULT_SHARES.feed });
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
