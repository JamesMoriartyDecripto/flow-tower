import { describe, expect, it } from 'vitest';
import { analysisQuery, parseAnalysisQuery, type AnalysisView } from '../src/core/analysis-query';

const view: AnalysisView = {
  source: 'job-1',
  project: 'R&D #2',
  job: 'run-9',
  range: [0.25, 0.75],
  hidden: ['reviewer', 'tester'],
  query: 'slow nodes',
};

describe('analysisQuery and parseAnalysisQuery', () => {
  it('reads back the view it wrote, with a project that holds & and #', () => {
    expect(parseAnalysisQuery(analysisQuery(view))).toEqual(view);
  });

  it('writes the range only when it is not the whole run', () => {
    expect(analysisQuery({ ...view, range: [0, 1] }).has('from')).toBe(false);
    expect(analysisQuery(view).get('from')).toBe('0.25');
  });

  it('gives back the defaults for a missing range and an empty view', () => {
    const parsed = parseAnalysisQuery(new URLSearchParams('source=job-1'));
    expect(parsed).toEqual({ source: 'job-1', project: null, job: null, range: [0, 1], hidden: [], query: '' });
  });
});

describe('parseAnalysisQuery refusals', () => {
  it.each([
    ['no source', 'analysis=1'],
    ['an empty source', 'source='],
    ['a from above 1', 'source=s&from=1.5'],
    ['a to below 0', 'source=s&to=-0.1'],
    ['a from that is not a number', 'source=s&from=half'],
    ['an empty to', 'source=s&to='],
    ['a from equal to the to', 'source=s&from=0.5&to=0.5'],
    ['a from above the to', 'source=s&from=0.8&to=0.2'],
  ])('refuses %s', (_name, query) => {
    expect(parseAnalysisQuery(new URLSearchParams(query))).toBeUndefined();
  });

  it('accepts the range edges 0 and 1', () => {
    expect(parseAnalysisQuery(new URLSearchParams('source=s&from=0&to=1'))?.range).toEqual([0, 1]);
  });
});
