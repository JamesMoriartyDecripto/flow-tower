import { describe, expect, it } from 'vitest';
import { stagesOf } from '../src/core/trace-stage';
import type { ResolvedNode, ResolvedTower } from '../src/core/types';

function node(id: string, layer: string, stage?: 'plan' | 'work' | 'review'): ResolvedNode {
  return {
    id,
    key: `${layer}.${id}`,
    layer,
    type: 'agent',
    label: id,
    tools: [],
    files: [],
    optionalFiles: [],
    missingOptional: [],
    status: 'ready',
    resources: [],
    ops: stage ? { stage } : {},
    meta: {},
  } as unknown as ResolvedNode;
}

function tower(name: string, nodes: ResolvedNode[]): ResolvedTower {
  return {
    id: `${name}.tower.yaml`,
    name,
    tags: [],
    runtimes: {},
    links: [],
    issues: [],
    layers: [{ id: 'main', index: 0, title: 'Main', nodes, edges: [] }],
  } as unknown as ResolvedTower;
}

const SHOP = tower('Shop', [node('planner', 'main', 'plan'), node('reviewer', 'main'), node('builder', 'main')]);

describe('stagesOf: the stage of a run from its tower and node', () => {
  it('gives the stage a node declares', () => {
    expect(stagesOf([SHOP])('Shop', 'main.planner')).toBe('plan');
  });

  it('gives review for a node with no declared stage whose role is a review', () => {
    expect(stagesOf([SHOP])('Shop', 'main.reviewer')).toBe('review');
  });

  it('gives undefined for a node with no declared stage and no review role', () => {
    expect(stagesOf([SHOP])('Shop', 'main.builder')).toBeUndefined();
  });

  it('gives undefined when the tower is not loaded or the node is not in it', () => {
    const stageOf = stagesOf([SHOP]);
    expect(stageOf('Sales', 'main.reviewer')).toBeUndefined();
    expect(stageOf('Shop', 'main.gone')).toBeUndefined();
  });

  it('gives undefined when the tower or the node is null', () => {
    const stageOf = stagesOf([SHOP]);
    expect(stageOf(null, 'main.planner')).toBeUndefined();
    expect(stageOf('Shop', null)).toBeUndefined();
  });

  it('lets a declared stage win over a role when two towers share a name, in either order', () => {
    const declared = tower('Shop', [node('reviewer', 'main', 'work')]);
    const plain = tower('Shop', [node('reviewer', 'main')]);
    expect(stagesOf([plain, declared])('Shop', 'main.reviewer')).toBe('work');
    expect(stagesOf([declared, plain])('Shop', 'main.reviewer')).toBe('work');
  });

  it('finds the stage whatever the letter case and outer spaces of the tower name', () => {
    expect(stagesOf([SHOP])('  shop ', 'main.planner')).toBe('plan');
    expect(stagesOf([tower(' SYLLABUS Forge ', [node('planner', 'main', 'plan')])])('syllabus forge', 'main.planner')).toBe(
      'plan',
    );
  });

  it('gives undefined for another tower name even when it differs only by spacing or case', () => {
    expect(stagesOf([SHOP])('Shopper', 'main.planner')).toBeUndefined();
    expect(stagesOf([SHOP])('Sho p', 'main.planner')).toBeUndefined();
  });
});
