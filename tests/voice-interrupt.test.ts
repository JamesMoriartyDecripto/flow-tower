import { describe, expect, it, vi } from 'vitest';
import { bargeIn } from '../src/app/voice/duplex';
import { createInterrupter } from '../src/app/voice/interrupt';
import { stripNoise } from '../src/app/voice/noise';

describe('Whisper noise around real words', () => {
  it('drops a noise sentence at the start or the end, keeps the words', () => {
    expect(stripNoise('Grazie.  ok mi spieghi questa torre')).toBe('ok mi spieghi questa torre');
    expect(stripNoise('no aspetta  Grazie.')).toBe('no aspetta');
  });

  it('returns a text that is only noise as it is', () => {
    expect(stripNoise('Grazie.')).toBe('Grazie.');
  });
});

describe('barge-in words', () => {
  it('stops on a short run of stop or wait words', () => {
    for (const t of ['No, wait.', 'un attimo!', 'Aspetta', 'hold on', 'no aspetta', 'basta', 'shut up', 'ok, stop']) {
      expect(bargeIn(t), t).toBe('stop');
    }
  });

  it('interrupts on a stop word followed by a real request, and on one word that is not a stop word', () => {
    expect(bargeIn('stop, vai al livello due')).toBe('interrupt');
    expect(bargeIn('no')).toBe('interrupt');
    expect(bargeIn('no aspetta il terzo livello')).toBe('interrupt');
  });

  it('ignores listening words, repeats included', () => {
    for (const t of ['ok', 'sì, certo', 'grazie grazie', 'va bene', 'mhm', 'yeah right']) {
      expect(bargeIn(t), t).toBe('ignore');
    }
  });
});

/** A fake clock and timers: later(fn, ms) runs when advance() passes its due time. */
function fakeWorld(speaking = true) {
  let t = 0;
  let timers: { due: number; fn: () => void }[] = [];
  const deps = {
    hold: vi.fn(),
    resume: vi.fn(),
    tooNoisy: vi.fn(),
    speaking: () => speaking,
    now: () => t,
    later: (fn: () => void, ms: number) => {
      const timer = { due: t + ms, fn };
      timers.push(timer);
      return () => { timers = timers.filter((x) => x !== timer); };
    },
  };
  const advance = (ms: number) => {
    const end = t + ms;
    for (;;) {
      const next = timers.filter((x) => x.due <= end).sort((a, b) => a.due - b.due)[0];
      if (!next) break;
      timers = timers.filter((x) => x !== next);
      t = next.due;
      next.fn();
    }
    t = end;
  };
  return { deps, advance, setSpeaking: (v: boolean) => { speaking = v; } };
}

/** One false alarm: a click heard while a reply played. */
function falseAlarm(m: ReturnType<typeof createInterrupter>, advance: (ms: number) => void) {
  m.voice();
  m.speechEnd();
  advance(200);
}

describe('interrupter', () => {
  it('holds on a voice and resumes on nothing or ignore, while the reply is still speaking', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    m.voice();
    expect(w.deps.hold).toHaveBeenCalledTimes(1);
    m.speechEnd();
    m.clip();
    m.settle('nothing');
    expect(w.deps.resume).toHaveBeenCalledTimes(1);
    m.speechEnd();
    m.voice();
    m.speechEnd();
    m.clip();
    m.settle('ignore');
    expect(w.deps.resume).toHaveBeenCalledTimes(2);
  });

  it('does not resume on a verdict that arrives while the user speaks again, but does on the next one', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    m.voice();
    m.clip();
    m.speechEnd();
    m.voice();
    m.settle('ignore');
    expect(w.deps.resume).not.toHaveBeenCalled();
    m.speechEnd();
    m.clip();
    m.settle('ignore');
    expect(w.deps.resume).toHaveBeenCalledTimes(1);
  });

  it('waits for the second verdict when two clips are transcribed', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    m.voice();
    m.speechEnd();
    m.clip();
    m.clip();
    m.settle('ignore');
    expect(w.deps.resume).not.toHaveBeenCalled();
    m.settle('nothing');
    expect(w.deps.resume).toHaveBeenCalledTimes(1);
  });

  it('resumes a click 200 ms after its end, but not when a clip follows', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    m.voice();
    m.speechEnd();
    w.advance(199);
    expect(w.deps.resume).not.toHaveBeenCalled();
    w.advance(1);
    expect(w.deps.resume).toHaveBeenCalledTimes(1);

    m.voice();
    m.speechEnd();
    m.clip();
    w.advance(500);
    expect(w.deps.resume).toHaveBeenCalledTimes(1);
  });

  it('keeps the hold when a new voice comes before the verdict', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    m.voice();
    m.clip();
    m.voice();
    m.settle('ignore');
    expect(w.deps.resume).not.toHaveBeenCalled();
    w.advance(12_000);
    expect(w.deps.resume).toHaveBeenCalledTimes(1);
  });

  it('turns itself off at the third false alarm within a minute, and calls tooNoisy once', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    falseAlarm(m, w.advance);
    falseAlarm(m, w.advance);
    expect(m.enabled()).toBe(true);
    falseAlarm(m, w.advance);
    falseAlarm(m, w.advance);
    expect(m.enabled()).toBe(false);
    expect(w.deps.tooNoisy).toHaveBeenCalledTimes(1);
    const holds = w.deps.hold.mock.calls.length;
    m.voice();
    expect(w.deps.hold).toHaveBeenCalledTimes(holds);
  });

  it('does not count false alarms when no reply was speaking, or spread over more than a minute', () => {
    const quiet = fakeWorld(false);
    const mq = createInterrupter(quiet.deps);
    for (let i = 0; i < 3; i++) falseAlarm(mq, quiet.advance);
    expect(mq.enabled()).toBe(true);
    expect(quiet.deps.tooNoisy).not.toHaveBeenCalled();

    const slow = fakeWorld(true);
    const ms = createInterrupter(slow.deps);
    falseAlarm(ms, slow.advance);
    falseAlarm(ms, slow.advance);
    slow.advance(60_001);
    falseAlarm(ms, slow.advance);
    expect(ms.enabled()).toBe(true);
  });

  it('enables again on reset, a new listening session', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    for (let i = 0; i < 3; i++) falseAlarm(m, w.advance);
    expect(m.enabled()).toBe(false);
    m.reset();
    expect(m.enabled()).toBe(true);
    m.voice();
    expect(w.deps.hold).toHaveBeenCalledTimes(4);
  });

  it('never holds longer than 12 s', () => {
    const w = fakeWorld(true);
    const m = createInterrupter(w.deps);
    m.voice();
    w.advance(11_999);
    expect(w.deps.resume).not.toHaveBeenCalled();
    w.advance(1);
    expect(w.deps.resume).toHaveBeenCalledTimes(1);
  });
});
