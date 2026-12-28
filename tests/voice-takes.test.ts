import { describe, expect, it } from 'vitest';
import { EARLY_MS, earlyStep, IDLE_CUT_MS, idleStep, MIN_SPEECH_MS, OVERLAP_MS, PAUSE_MS } from '../src/app/voice/takes';

const TICK_MS = 40;

/** Replays the mic's silence rollover: a second recorder opens after IDLE_CUT_MS, the older one is dropped after OVERLAP_MS. */
function startOfKeptRecorder(speechAt: number): number {
  let current = 0;
  let next: number | undefined;
  for (let now = 0; now <= speechAt; now += TICK_MS) {
    const speaking = now === speechAt;
    const step = idleStep(now, current, next, speaking);
    if (step === 'open') next = now;
    else if (step === 'swap' && next !== undefined) { current = next; next = undefined; }
    else if (step === 'drop') next = undefined;
  }
  return current;
}

describe('silence rollover (takes.ts)', () => {
  it('keeps the recorder while the idle time is at most IDLE_CUT_MS', () => {
    expect(idleStep(1500, 0, undefined, false)).toBe('keep');
    expect(idleStep(1501, 0, undefined, false)).toBe('open');
  });

  it('keeps the second recorder until OVERLAP_MS has passed, then swaps', () => {
    expect(idleStep(499, 0, 0, false)).toBe('keep');
    expect(idleStep(500, 0, 0, false)).toBe('swap');
  });

  it('drops the second recorder as soon as speech starts, and keeps the only one', () => {
    expect(idleStep(1000, 0, 900, true)).toBe('drop');
    expect(idleStep(1000, 0, undefined, true)).toBe('keep');
  });

  it('never keeps a recorder that started less than OVERLAP_MS before speech, except at session start', () => {
    for (let speechAt = 0; speechAt <= 5000; speechAt += TICK_MS) {
      const kept = startOfKeptRecorder(speechAt);
      if (speechAt >= OVERLAP_MS) expect(speechAt - kept).toBeGreaterThanOrEqual(OVERLAP_MS);
      else expect(kept).toBe(0);
    }
  });

  it('sends an early copy once the silence passes EARLY_MS, not before', () => {
    expect(EARLY_MS).toBe(300);
    // speech from 0 to 1000 ms, silent since 1000 ms
    expect(earlyStep(1300, true, 0, 1000, false, false)).toBe('keep');
    expect(earlyStep(1301, true, 0, 1000, false, false)).toBe('send');
  });

  it('sends no early copy for speech shorter than MIN_SPEECH_MS', () => {
    expect(MIN_SPEECH_MS).toBe(200);
    // 160 ms of speech, then 340 ms of silence
    expect(earlyStep(1500, true, 1000, 1160, false, false)).toBe('keep');
    // 200 ms of speech, then 301 ms of silence
    expect(earlyStep(1501, true, 1000, 1200, false, false)).toBe('send');
  });

  it('sends one early copy per silence', () => {
    expect(earlyStep(1400, true, 0, 1000, false, true)).toBe('keep');
    expect(earlyStep(1500, true, 0, 1000, false, true)).toBe('keep');
  });

  it('drops the early copy when the user speaks again, and the next silence sends a new one', () => {
    expect(earlyStep(1500, true, 0, 1500, true, true)).toBe('drop');
    expect(earlyStep(1540, true, 0, 1500, false, false)).toBe('keep');
    expect(earlyStep(1840, true, 0, 1500, false, false)).toBe('send');
  });

  it('sets the pause choices and the idle cut to the values in the spec', () => {
    expect(PAUSE_MS).toEqual({ quick: 600, normal: 900, long: 1400 });
    expect(IDLE_CUT_MS).toBe(1500);
  });
});
