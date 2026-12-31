import { classifyNode } from './roles.ts';
import { STAGES } from './schema.ts';
import type { ResolvedTower } from './types.ts';

export type Stage = (typeof STAGES)[number];

/** The form a tower name is compared in: outer spaces and letter case do not tell two towers apart. */
export const towerKey = (name: string) => name.trim().toLowerCase();

/**
 * Builds the lookup of a run's stage from the towers of the workspace, by the tower's name and the node's key.
 * A stage the node declares wins over one its role implies. A node with neither gives undefined.
 */
export function stagesOf(towers: ResolvedTower[]): (tower: string | null, node: string | null) => Stage | undefined {
  const declared = new Map<string, Stage>();
  const byRole = new Map<string, Stage>();
  for (const tower of towers) {
    for (const node of tower.layers.flatMap((layer) => layer.nodes)) {
      const key = JSON.stringify([towerKey(tower.name), node.key]);
      if (node.ops.stage !== undefined) declared.set(key, node.ops.stage);
      else if (classifyNode(node).role === 'review') byRole.set(key, 'review');
    }
  }
  return (tower, node) => {
    if (tower === null || node === null) return undefined;
    const key = JSON.stringify([towerKey(tower), node]);
    return declared.get(key) ?? byRole.get(key);
  };
}
