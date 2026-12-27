import { describe, expect, it } from 'vitest';
import { selectGroups, selectValue, type Scope } from '../src/app/trace/scope';
import { emptyTraceText, jobPlace } from '../src/app/trace/words';

const scope: Scope = { names: ['Flow Tower'], repo: 'flow-tower' };
const job = (tower: string | null, project: string | null, id: string) => ({ tower, project, id });
const summary = (tower: string | null, project: string | null, id: string) => ({ source: 'squad', ...job(tower, project, id), job: id });

describe('job select value', () => {
  it('names the option of a job the select lists, the file of this tower, or nothing for a file of another tower', () => {
    const listed = summary('Flow Tower', 'flow-tower', 'own');
    const imported = { job: { source: 'squad', ...job('Flow Tower', 'other-repo', 'imported') } };
    const foreign = { job: { source: 'squad', ...job('Elsewhere', null, 'foreign') } };

    expect(selectValue([listed], [], scope, listed)).toBe('listed:0');
    expect(selectValue([], [imported], scope, imported.job)).toBe('opened:0');
    expect(selectValue([], [foreign], scope, foreign.job)).toBe('');
  });

  it('is empty for a listed job of another tower, which the select does not offer', () => {
    const stranger = summary('Elsewhere', 'flow-tower', 'stranger');
    expect(selectValue([stranger], [], scope, stranger)).toBe('');
  });
});

describe('job select groups', () => {
  it('puts this project first, other projects of the tower next, and opened files of the tower last', () => {
    const own = job('Flow Tower', 'flow-tower', 'own');
    const other = job('flow tower', 'other-repo', 'other');
    const stranger = job('Elsewhere', 'flow-tower', 'stranger');
    const imported = { job: job('Flow Tower', 'other-repo', 'imported') };
    const foreignFile = { job: job('Elsewhere', null, 'foreign') };

    const groups = selectGroups([own, other, stranger], [imported, foreignFile], scope);

    expect(groups.own.map((j) => j.id)).toEqual(['own']);
    expect(groups.others.map((j) => j.id)).toEqual(['other']);
    expect(groups.imported.map((o) => o.job.id)).toEqual(['imported']);
  });
});

describe('the place line of a job', () => {
  it('shows the tower and the project when both are recorded', () => {
    expect(jobPlace({ tower: 'Flow Tower', project: 'flow-tower' })).toBe('Flow Tower · flow-tower');
  });

  it('shows only the part that is recorded', () => {
    expect(jobPlace({ tower: 'Flow Tower', project: null })).toBe('Flow Tower');
    expect(jobPlace({ tower: null, project: 'flow-tower' })).toBe('flow-tower');
  });

  it('is empty when neither is recorded', () => {
    expect(jobPlace({ tower: undefined, project: null })).toBe('');
  });
});

describe('the empty Trace panel', () => {
  it('names the tower and counts the jobs that name no tower only when there are some', () => {
    expect(emptyTraceText('Flow Tower', 0, 0, 0)).toEqual({
      title: 'Nothing recorded for Flow Tower yet',
      line: "Jobs appear here when the system this tower describes records them under this tower's name.",
      unnamed: undefined,
    });
    expect(emptyTraceText('Flow Tower', 3, 0, 0).unnamed).toBe('3 recorded jobs name no tower.');
  });

  it('says the tower has jobs in other projects when some are recorded there', () => {
    expect(emptyTraceText('Flow Tower', 0, 0, 2).title).toBe('Nothing recorded for Flow Tower in this project yet');
    expect(emptyTraceText('Flow Tower', 0, 0, 0).title).toBe('Nothing recorded for Flow Tower yet');
  });

  it('asks for a job of the tower when its own jobs exist but none is open', () => {
    expect(emptyTraceText('Flow Tower', 0, 1, 0)).toMatchObject({ title: 'No job open', line: 'Choose a job of Flow Tower:' });
    expect(emptyTraceText('Flow Tower', 0, 1, 2).title).toBe('No job open');
  });
});
