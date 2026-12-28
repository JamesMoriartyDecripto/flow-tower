import type { TraceEvent, TraceFinding } from '../../../core/trace';
import { Card } from '../chartParts';
import { OTHER } from '../costRows';
import { FlowChart } from './FlowChart';
import type { FlowItem } from './flowModel';
import { SEVERITIES } from './tiles';

const NOT_RECORDED = 'Not recorded';
const OUTCOME_NAMES: Record<NonNullable<TraceFinding['outcome']>, string> = {
  fixed: 'Fixed',
  postponed: 'Postponed',
  dropped: 'Dropped',
};

/** One item per agent, severity and outcome of the findings in `events`, each sourced by the runs that raised them. */
export function reviewItems(events: TraceEvent[], hues: Map<string, string>): FlowItem<TraceEvent>[] {
  const byPath = new Map<string, FlowItem<TraceEvent>>();
  for (const e of events) {
    if (e.run === undefined) continue;
    const { agent } = e.run;
    for (const f of e.run.findings) {
      const path = [agent, f.severity, f.outcome ? OUTCOME_NAMES[f.outcome] : NOT_RECORDED];
      const key = JSON.stringify(path);
      const prev = byPath.get(key);
      byPath.set(key, {
        path,
        value: (prev?.value ?? 0) + 1,
        color: hues.get(agent) ?? OTHER,
        strong: f.outcome === 'fixed',
        sources: prev?.sources.includes(e) ? prev.sources : [...(prev?.sources ?? []), e],
      });
    }
  }
  return [...byPath.values()];
}

/** The order of each stage: agents by count, severities high to low, then the outcomes. */
function reviewOrders(items: FlowItem<TraceEvent>[]): string[][] {
  const totals = new Map<string, number>();
  for (const it of items) totals.set(it.path[0], (totals.get(it.path[0]) ?? 0) + it.value);
  const agents = [...totals].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  return [agents, SEVERITIES, [...Object.values(OUTCOME_NAMES), NOT_RECORDED]];
}

/** How the objections of the reviews were raised and ended; null when there is no finding. */
export function ReviewFlow({
  events,
  hues,
  onPick,
}: {
  events: TraceEvent[];
  hues: Map<string, string>;
  onPick: (sources: TraceEvent[]) => void;
}) {
  const items = reviewItems(events, hues);
  if (items.length === 0) return null;
  return (
    <Card title="Did the reviews help?" note="Each objection: who raised it, how serious it was, how it ended.">
      <FlowChart
        label="Did the reviews help?"
        items={items}
        orders={reviewOrders(items)}
        nodeColor={(node) => (node.name === OUTCOME_NAMES.fixed ? 'var(--live-done)' : (hues.get(node.name) ?? OTHER))}
        text={(n) => String(n)}
        height={330}
        onPick={onPick}
      />
    </Card>
  );
}
