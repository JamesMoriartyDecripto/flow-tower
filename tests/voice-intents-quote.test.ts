import { describe, expect, it } from 'vitest';
import { decisionQuestions } from '../src/core/voice-intents';

describe('decision prompt keeps a transcript inside its quotes (#518)', () => {
  it('turns a double quote and a newline in the heard text into a single quote and one space', () => {
    expect(decisionQuestions('apri "triage"\n ora', { none: 'x' }).state).toBe(`Heard: "apri 'triage' ora"`);
  });

  it('leaves a plain phrase unchanged', () => {
    expect(decisionQuestions('vai al piano terra', { none: 'x' }).state).toBe('Heard: "vai al piano terra"');
  });
});
