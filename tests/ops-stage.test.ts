import { describe, expect, it } from 'vitest';
import { opsRows } from '../src/app/ops';
import { buildTower } from '../src/core/loader';
import { TowerSchema, type TowerDef } from '../src/core/schema';
import type { ResolvedTower } from '../src/core/types';

const none = { read: async () => undefined };

/** Builds a resolved tower from a plain definition, the same way the loader does (copied from ops-effect.test.ts). */
async function build(def: Partial<TowerDef> & { nodes: Record<string, unknown>[]; edges?: string[]; links?: string[] }): Promise<ResolvedTower> {
  const { nodes, edges = [], links = [], ...rest } = def;
  const parsed = TowerSchema.parse({
    name: 'T',
    ...rest,
    layers: [{ id: 'l', title: 'L', nodes, edges }],
    links,
  });
  return buildTower(parsed, 't', none, []);
}

describe('schema: stage', () => {
  it('accepts plan, work and review, and rejects an unknown stage', () => {
    for (const stage of ['plan', 'work', 'review']) {
      expect(() => TowerSchema.parse({ name: 'T', layers: [{ id: 'l', title: 'L', nodes: [{ id: 'a', stage }] }] })).not.toThrow();
    }
    expect(() => TowerSchema.parse({ name: 'T', layers: [{ id: 'l', title: 'L', nodes: [{ id: 'a', stage: 'audit' }] }] })).toThrow();
  });

  it('a node takes the stage of its agent; its own stage wins', async () => {
    const t = await build({
      agents: { planner: { model: 'm', stage: 'plan' } },
      nodes: [
        { id: 'a', type: 'agent', agent: 'planner' },
        { id: 'b', type: 'agent', agent: 'planner', stage: 'review' },
      ],
    });
    const nodes = t.layers[0].nodes;
    expect(nodes.find((n) => n.id === 'a')?.ops.stage).toBe('plan');
    expect(nodes.find((n) => n.id === 'b')?.ops.stage).toBe('review');
  });

  it('opsRows shows the stage', () => {
    const rows = opsRows({ stage: 'review' });
    expect(rows.stage).toBe('review');
  });
});
