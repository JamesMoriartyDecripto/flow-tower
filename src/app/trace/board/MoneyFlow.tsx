import type { TraceEvent, TracePhase } from '../../../core/trace';
import { Card } from '../chartParts';
import { OTHER } from '../costRows';
import { costOf } from '../stats';
import { usd } from '../time';
import { countOf } from '../words';
import { FlowChart } from './FlowChart';
import { foldStage, type FlowItem } from './flowModel';

const FINISHED = 'Finished';
const DID_NOT_FINISH = 'Did not finish';
const OTHER_AGENTS = 'other agents';
const OTHER_PHASES = 'other phases';

/** One item per agent, phase and end of the runs with a known cost; a single phase leaves its stage out. */
export function moneyItems(phases: TracePhase[], hues: Map<string, string>): FlowItem<TraceEvent>[] {
  const single = phases.length === 1;
  const byPath = new Map<string, FlowItem<TraceEvent>>();
  for (const phase of phases) {
    for (const e of phase.events) {
      if (e.run?.cost === undefined) continue;
      const { agent, cost } = e.run;
      const end = e.failed ? DID_NOT_FINISH : FINISHED;
      const path = single ? [agent, end] : [agent, phase.name, end];
      const key = JSON.stringify(path);
      const prev = byPath.get(key);
      byPath.set(key, {
        path,
        value: (prev?.value ?? 0) + cost,
        color: hues.get(agent) ?? OTHER,
        strong: e.failed === true,
        sources: [...(prev?.sources ?? []), e],
      });
    }
  }
  const items = [...byPath.values()].filter((it) => it.value > 0);
  const byAgent = foldStage(items, 0, 5, OTHER_AGENTS);
  return single ? byAgent : foldStage(byAgent, 1, 7, OTHER_PHASES);
}

/** The order of each stage: agents by cost, phases in the order of the job, then the ends. */
function moneyOrders(items: FlowItem<TraceEvent>[], phases: TracePhase[]): string[][] {
  const totals = new Map<string, number>();
  for (const it of items) totals.set(it.path[0], (totals.get(it.path[0]) ?? 0) + it.value);
  const agents = [...totals].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const ends = [FINISHED, DID_NOT_FINISH];
  if (phases.length === 1) return [agents, ends];
  return [agents, [...new Set(phases.map((p) => p.name)), OTHER_PHASES], ends];
}

/** Where the known run costs went, by agent, phase and end; null when no run has a known cost. */
export function MoneyFlow({
  phases,
  hues,
  onPick,
}: {
  phases: TracePhase[];
  hues: Map<string, string>;
  onPick: (sources: TraceEvent[]) => void;
}) {
  const cost = costOf(phases.flatMap((p) => p.events));
  if (cost.known === undefined) return null;
  const items = moneyItems(phases, hues);
  if (items.length === 0) return null;
  const unknown =
    cost.unknown > 0 ? ` ${countOf(cost.unknown, 'run has', 'runs have')} an unknown cost and ${cost.unknown === 1 ? 'is' : 'are'} left out.` : '';
  return (
    <Card title="Where did the money go?" note={`The width is the cost. The colour stays with the agent up to the end.${unknown}`}>
      <FlowChart
        label="Where did the money go?"
        items={items}
        orders={moneyOrders(items, phases)}
        nodeColor={(node) => (node.name === DID_NOT_FINISH ? 'var(--error)' : (hues.get(node.name) ?? OTHER))}
        text={usd}
        height={350}
        onPick={onPick}
      />
    </Card>
  );
}
