import { describe, expect, it } from 'vitest';
import { readiness, untickedForPerson } from '../tools/squad/gate.mjs';

const green = {
  checks: [{ name: 'build', bucket: 'pass' }, { name: 'docs', bucket: 'skipping' }],
  pr: { mergeable: 'MERGEABLE', isDraft: false, headRefOid: 'abc' },
  localHead: 'abc',
  lastCommitAt: 1000,
  verdicts: [
    { role: 'reviewer', verdict: 'approve', findings: [], at: 2000, commit: 'abc' },
    { role: 'security', verdict: 'approve', findings: [], at: 2000, commit: 'abc' },
  ],
};

const with_ = (patch: Record<string, unknown>) => ({ ...green, ...patch });

describe('readiness findings left for a person', () => {
  const LEFT = '1 finding(s) left for a person, not ticked in the pull request';
  const withBody = (body: string) => with_({ pr: { ...green.pr, body } });

  it('one unticked line under the heading gives the reason with 1', () => {
    const body = 'Refs #1\n\nFor a person before the merge:\n- [ ] R1 (`src/a.ts:3`): bug\n\nPlan:\n- x';
    expect(readiness(withBody(body)).reasons).toEqual([LEFT]);
  });

  it('one unticked and one ticked line count only the unticked one', () => {
    const body = 'For a person before the merge:\n- [ ] R1 (`src/a.ts:3`): bug\n- [x] R2 (`src/a.ts:4`): bug';
    expect(readiness(withBody(body)).reasons).toEqual([LEFT]);
  });

  it('all lines ticked gives READY', () => {
    const body = 'For a person before the merge:\n- [x] R1 (`src/a.ts:3`): bug\n- [X] R2 (`src/a.ts:4`): bug';
    expect(readiness(withBody(body))).toEqual({ ready: true, reasons: [] });
  });

  it('a body with carriage returns still counts its unticked lines', () => {
    const body = 'For a person before the merge:\r\n- [ ] R1 (`src/a.ts:3`): bug\r\n- [ ] R2 (`src/a.ts:4`): bug\r\n';
    expect(readiness(withBody(body)).reasons).toEqual(['2 finding(s) left for a person, not ticked in the pull request']);
  });

  it('an unticked line under another heading does not count', () => {
    const body = 'Open findings (after the last fix round):\n- [ ] R1 (`src/a.ts:3`): bug';
    expect(readiness(withBody(body))).toEqual({ ready: true, reasons: [] });
  });

  it('a missing body gives READY', () => {
    expect(readiness(green)).toEqual({ ready: true, reasons: [] });
  });
});

describe('untickedForPerson section end', () => {
  it('a note written right after the heading does not hide the boxes', () => {
    const body = 'For a person before the merge:\nChecked by hand.\n- [ ] R1 (`a.ts:1`): bug';
    expect(untickedForPerson(body)).toBe(1);
  });

  it('a note between two boxes does not hide the second box', () => {
    const body = 'For a person before the merge:\n- [ ] R1 (`a.ts:1`): bug\nNote from the lead.\n- [ ] R2 (`a.ts:2`): bug';
    expect(untickedForPerson(body)).toBe(2);
  });

  it('a box after Plan: does not count', () => {
    const body = 'For a person before the merge:\n- [ ] R1 (`a.ts:1`): bug\nPlan:\n- [ ] R2 (`a.ts:2`): bug';
    expect(untickedForPerson(body)).toBe(1);
  });

  it('with two headings each box is counted once', () => {
    const body = 'For a person before the merge:\n- [ ] R1 (`a.ts:1`): bug\n\nFor a person before the merge:\n- [ ] R2 (`a.ts:2`): bug';
    expect(untickedForPerson(body)).toBe(2);
  });

  it('counts the unticked lines under a repeated heading, not only the first one', () => {
    const body = 'For a person before the merge:\nsee below\n\nFor a person before the merge:\n- [ ] R1 (`a.ts:1`): bug';
    expect(untickedForPerson(body)).toBe(1);
  });
});
