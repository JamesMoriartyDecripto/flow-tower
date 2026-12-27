import { describe, expect, it } from 'vitest';
import { traceTargetsOf } from '../src/core/voice-trace-intents';

describe('decision targets in a long job (#529)', () => {
  const phases = Array.from({ length: 450 }, (_, i) => ({ name: `Phase ${i + 1}`, runs: 1 }));

  it('names every role even when the job has more phases than the limit', () => {
    const targets = traceTargetsOf({ phases, roles: ['coder', 'reviewer'] });
    expect(Object.keys(targets)).toHaveLength(400);
    expect(targets.role_coder).toBe('Role "coder"');
    expect(targets.role_reviewer).toBe('Role "reviewer"');
    expect(targets.phase_1).toBe('Phase 1: Phase 1, 1 runs');
  });
});
