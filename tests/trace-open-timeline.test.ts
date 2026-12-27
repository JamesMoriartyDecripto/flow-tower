import { describe, expect, it } from 'vitest';
import type { Workspace } from '../src/core/types';
import type { TraceJob } from '../src/core/trace';
import { placeTimeline } from '../src/app/trace/openTimeline';
import { aloneLine, type OpenedJob } from '../src/app/trace/opened';

const workspace = {
  projects: ['lib'],
  towers: {
    lib: { id: 'lib', name: 'Library', layers: [{ nodes: [{ tower: 'core' }] }] },
    core: { id: 'core', name: 'Core', layers: [] },
  },
} as unknown as Workspace;

function fileOf(tower: string | undefined): OpenedJob {
  const job: TraceJob = { id: 'job-1', source: 'local', project: 'flow-tower', tower, phases: [] };
  return { job, from: 'me', made: 0, texts: {} };
}

const repos = {};

describe('placing a timeline file', () => {
  it('opens a file with no tower alone', () => {
    expect(placeTimeline(fileOf(undefined), { workspace, repos, scope: { names: [] } })).toEqual({ kind: 'alone' });
  });

  it('opens a file over the tower in the scope before it searches the library', () => {
    expect(placeTimeline(fileOf('Core'), { workspace, repos, scope: { names: ['core'] } })).toEqual({ kind: 'here' });
  });

  it('opens a file over a tower found in the library, with the path to it', () => {
    expect(placeTimeline(fileOf('Core'), { workspace, repos, scope: { names: [] } })).toEqual({ kind: 'tower', path: ['lib', 'core'] });
  });

  it('opens alone a file whose tower is not in the library', () => {
    expect(placeTimeline(fileOf('Missing'), { workspace, repos, scope: { names: [] } })).toEqual({ kind: 'alone' });
  });
});

describe('the line of a job opened alone', () => {
  it('names who sent the file and the tower it is missing', () => {
    expect(aloneLine({ ...fileOf('Core'), from: 'Ana' })).toBe('Imported from Ana. Its tower, Core, is not on this machine.');
  });

  it('says it is imported when the file names no sender', () => {
    expect(aloneLine({ ...fileOf('Core'), from: '' })).toBe('Imported. Its tower, Core, is not on this machine.');
  });

  it('says the file names no tower when it has none', () => {
    expect(aloneLine(fileOf(undefined))).toBe('This file does not name its tower.');
  });
});
