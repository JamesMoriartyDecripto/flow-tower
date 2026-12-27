import { beforeEach, describe, expect, it } from 'vitest';
import { runTraceAction } from '../src/app/trace/keys';
import { useTrace } from '../src/app/trace/store';

describe('Escape in the trace space', () => {
  beforeEach(() => {
    useTrace.setState({ space: 'trace', alone: false, phase: undefined, event: undefined, hidden: new Set(), picked: new Set(), query: '' });
  });

  it('goes back to the tower when the job opened alone has nothing left to undo', () => {
    useTrace.setState({ alone: true });
    runTraceAction('back');
    expect(useTrace.getState().space).toBe('tower');
  });
});
