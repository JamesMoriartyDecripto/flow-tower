/**
 * Who interrupts a reply (#518). The mic hears a voice, so the reply is held while the clip is transcribed;
 * the verdict on that clip then decides whether the mic resumes (the caller has already stopped the reply
 * when it was a real interruption). Pure: the caller wires the mic, the player and the transcriber in deps.
 */
export interface InterrupterDeps {
  hold(): void;
  resume(): void;
  speaking(): boolean;
  tooNoisy(): void;
  now?(): number;
  later?(fn: () => void, ms: number): () => void;
}

export type Verdict = 'real' | 'nothing' | 'ignore';

/** A speech end with no clip after it within this time was a click or a cough. */
const CLICK_MS = 200;
const HOLD_MAX_MS = 12_000;
/** Speakers reaching the mic: this many false alarms within the window turn the barge-in off. */
const ALARM_WINDOW_MS = 60_000;
const ALARMS_TO_DISABLE = 3;

export function createInterrupter(deps: InterrupterDeps) {
  const now = deps.now ?? Date.now;
  const later = deps.later ?? ((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  });
  let enabled = true;
  let clips = 0;
  let replyWasSpeaking = false;
  let held = false;
  let userSpeaking = false;
  let alarms: number[] = [];
  let cancelClick: (() => void) | undefined;
  let cancelLimit: (() => void) | undefined;

  function release() {
    cancelLimit?.();
    cancelLimit = undefined;
    clips = 0;
    held = false;
    userSpeaking = false;
    replyWasSpeaking = false;
    deps.resume();
  }

  function falseAlarm() {
    const t = now();
    alarms = [...alarms.filter((a) => t - a <= ALARM_WINDOW_MS), t];
    if (enabled && alarms.length >= ALARMS_TO_DISABLE) {
      enabled = false;
      deps.tooNoisy();
    }
  }

  function settle(verdict: Verdict) {
    if (clips > 0) clips -= 1;
    if (verdict === 'nothing' && replyWasSpeaking) falseAlarm();
    if (clips > 0 || userSpeaking) return;
    release();
  }

  return {
    enabled: () => enabled,

    voice() {
      if (!enabled) return;
      held = true;
      userSpeaking = true;
      replyWasSpeaking ||= deps.speaking();
      deps.hold();
      cancelLimit ??= later(release, HOLD_MAX_MS);
    },

    speechEnd() {
      if (!held) return;
      userSpeaking = false;
      cancelClick = later(() => {
        cancelClick = undefined;
        if (clips === 0) settle('nothing');
      }, CLICK_MS);
    },

    clip() {
      clips += 1;
      cancelClick?.();
      cancelClick = undefined;
    },

    settle,

    reset() {
      enabled = true;
      alarms = [];
      cancelClick?.();
      cancelClick = undefined;
      release();
    },
  };
}
