import { describe, expect, it } from 'vitest';
import { otherScript } from '../src/app/voice/noise';

describe('a transcript in another script', () => {
  it('is flagged when its letters are not Latin', () => {
    for (const t of ['افتح', 'Привет', '你好 123']) {
      expect(otherScript(t), t).toBe(true);
    }
  });

  it('is not flagged for Latin letters, mixed or without letters', () => {
    for (const t of ['apri il triage', 'perché', 'apri افتح', '123', '', '…']) {
      expect(otherScript(t), t).toBe(false);
    }
  });
});
