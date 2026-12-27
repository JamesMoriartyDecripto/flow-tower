import { describe, expect, it } from 'vitest';
import { decisionQuestions, readDecision, targetsOf } from '../src/core/voice-intents';
import { MAX_TARGETS, traceTargetsOf } from '../src/core/voice-trace-intents';
import { loadLibrary } from '../src/core/loader';

const job = { phases: [{ name: 'Plan', runs: 3 }, { name: 'Build', runs: 5 }], roles: ['qa', 'dev'] };

describe('decision target question', () => {
  it('asks for the phase or role in trace, and for the layer or node in the tower', async () => {
    const { workspace } = await loadLibrary(['examples/dev-squad', 'examples/db-api-playbook', 'examples/physics-notes']);
    const tower = workspace.towers['dev-squad/dev-squad.tower.yaml'];
    const inTrace = decisionQuestions('pausa', traceTargetsOf(job), undefined, 'trace').questions.target.instructions;
    const inTower = decisionQuestions('pausa', targetsOf(tower)).questions.target.instructions;
    expect(inTrace).toContain('Which phase or role does the user name or describe?');
    expect(inTower).toContain('Which layer or node does the user name or describe?');
  });
});

describe('traceTargetsOf', () => {
  it('lists none first, then each phase as phase_<n> with its run count, then each role by name', () => {
    expect(traceTargetsOf(job)).toEqual({
      none: 'No phase or role is named or described',
      phase_1: 'Phase 1: Plan, 3 runs',
      phase_2: 'Phase 2: Build, 5 runs',
      role_qa: 'Role "qa"',
      role_dev: 'Role "dev"',
    });
  });

  it('keeps at most MAX_TARGETS targets, none included, and drops the rest', () => {
    const roles = Array.from({ length: 500 }, (_, i) => `r${i}`);
    const targets = traceTargetsOf({ phases: [], roles });
    expect(Object.keys(targets)).toHaveLength(MAX_TARGETS);
    expect(Object.keys(targets)[0]).toBe('none');
  });
});

describe('readDecision in trace', () => {
  it('reads a go_to_phase as sure only when both probabilities are', () => {
    const answers = (target: number) => ({
      action: { choice: 'go_to_phase', probabilities: { go_to_phase: 0.9 } },
      target: { choice: 'phase_2', probabilities: { phase_2: target } },
    });
    expect(readDecision(answers(0.3), 'trace')).toEqual({ action: 'go_to_phase', target: 'phase_2', p: 0.3 });
    expect(readDecision(answers(0.85), 'trace')).toEqual({ action: 'go_to_phase', target: 'phase_2', p: 0.85 });
  });

  it('refuses a tower action in trace, and a trace action in the tower', () => {
    const open = { action: { choice: 'overview', probabilities: { overview: 0.9 } }, target: { choice: 'none', probabilities: { none: 0.9 } } };
    const phase = { action: { choice: 'go_to_phase', probabilities: { go_to_phase: 0.9 } }, target: { choice: 'none', probabilities: { none: 0.9 } } };
    expect(readDecision(open, 'trace')).toBeUndefined();
    expect(readDecision(phase)).toBeUndefined();
    expect(readDecision(phase, 'trace')).toMatchObject({ action: 'go_to_phase' });
  });
});
