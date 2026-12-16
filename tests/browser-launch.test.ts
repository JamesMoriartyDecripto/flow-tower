import { describe, expect, it } from 'vitest';
import { launchChromium, type BrowserLike, type LaunchOptions } from '../src/cli/browser.ts';

/**
 * A fake `launch`: each call records its options; `failFirst` makes that many calls throw, `failAll` makes every
 * call throw (no bundled Chromium, no installed Chrome).
 */
function fakeLaunch(opts: { failFirst?: number; failAll?: boolean } = {}) {
  const calls: LaunchOptions[] = [];
  const launch = async (options: LaunchOptions): Promise<BrowserLike> => {
    calls.push(options);
    if (opts.failAll || calls.length <= (opts.failFirst ?? 0)) throw new Error('no browser');
    return { newPage: async () => { throw new Error('not used'); }, close: async () => {} };
  };
  return { launch, calls };
}

describe('launchChromium', () => {
  it('returns the bundled Chromium after one launch with no options', async () => {
    const f = fakeLaunch();
    const browser = await launchChromium(f.launch);
    expect(browser).not.toBeNull();
    expect(f.calls).toEqual([{}]);
  });

  it('falls back to the installed Chrome when the bundled Chromium fails', async () => {
    const f = fakeLaunch({ failFirst: 1 });
    const browser = await launchChromium(f.launch);
    expect(browser).not.toBeNull();
    expect(f.calls).toEqual([{}, { channel: 'chrome' }]);
  });

  it('returns null after two launches when neither Chromium nor Chrome starts', async () => {
    const f = fakeLaunch({ failAll: true });
    const browser = await launchChromium(f.launch);
    expect(browser).toBeNull();
    expect(f.calls).toEqual([{}, { channel: 'chrome' }]);
  });
});
