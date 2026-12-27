import { describe, expect, it } from 'vitest';
import type { ResolvedTower, Workspace } from '../src/core/types';
import { belongs, jobsFor, scopeOf, towerFor } from '../src/app/trace/scope';

function tower(id: string, name: string): ResolvedTower {
  return { id, name, tags: [], runtimes: {}, layers: [], links: [], issues: [] };
}

const ws = {
  projects: ['shop', 'billing'],
  towers: {
    shop: { ...tower('shop', 'Shop'), layers: [{ id: 'l', name: 'l', nodes: [{ tower: 'checkout' }] }] },
    checkout: tower('checkout', 'Checkout'),
    billing: tower('billing', 'Billing'),
    'billing-copy': tower('billing-copy', 'Billing'),
  },
} as unknown as Workspace;

describe('trace scope: which jobs belong to the open tower', () => {
  it('a nested tower sees the jobs of its parent tower', () => {
    const scope = scopeOf(ws, ['shop', 'checkout'], { shop: 'shop-repo', checkout: 'shop-repo' });
    const jobs = [{ tower: 'Shop', project: 'shop-repo' }, { tower: 'Checkout', project: 'shop-repo' }];
    expect(jobsFor(jobs, scope).own).toEqual(jobs);
  });

  it('puts a job of another project with the same tower name in others', () => {
    const scope = { names: ['Billing'], repo: 'shop-repo' };
    const mine = { tower: 'Billing', project: 'shop-repo' };
    const theirs = { tower: 'billing ', project: 'other-repo' };
    expect(jobsFor([mine, theirs], scope)).toEqual({ own: [mine], others: [theirs], unnamed: 0 });
  });

  it('counts the jobs that name no tower as unnamed', () => {
    const scope = { names: ['Billing'], repo: 'shop-repo' };
    const jobs = [{ tower: null, project: 'shop-repo' }, { project: 'shop-repo' }, { tower: 'Billing', project: 'shop-repo' }];
    expect(jobsFor(jobs, scope).unnamed).toBe(2);
  });

  it('matches no job when there is no tower on screen', () => {
    expect(belongs({ names: [] }, 'Billing')).toBe(false);
    expect(belongs({ names: ['Billing'] }, undefined)).toBe(false);
    expect(belongs({ names: ['Billing'] }, '  BILLING ')).toBe(true);
  });

  it('keeps the job of any project when the scope has no folder name', () => {
    const jobs = [{ tower: 'Billing', project: 'a' }, { tower: 'Billing', project: 'b' }];
    expect(jobsFor(jobs, { names: ['Billing'] }).own).toEqual(jobs);
  });

  it('chooses the tower of a timeline file by project, else by library order', () => {
    const repos = { billing: 'shop-repo', 'billing-copy': 'other-repo' };
    expect(towerFor(ws, repos, { tower: 'Billing', project: 'other-repo' })).toBe('billing-copy');
    expect(towerFor(ws, repos, { tower: 'Billing', project: 'unknown' })).toBe('billing');
    expect(towerFor(ws, repos, { tower: 'Missing', project: 'shop-repo' })).toBeUndefined();
  });
});
