import type { TraceEvent, TracePhase } from '../../../core/trace';
import { Bar, Card, Legend, type Part } from '../chartParts';
import { runDots, type RunDot } from '../costRows';
import { eventLabel } from '../labels';
import { usd } from '../time';

const SHOWN = 9;

function nameOf({ event, agent }: RunDot, phases: TracePhase[]): string {
  if (event.title !== agent) return event.title;
  const phase = phases.find((p) => p.events.includes(event));
  return phase ? `${agent} · ${phase.name}` : agent;
}

function partsOf({ cost, cut, color }: RunDot): Part[] {
  return [
    { value: cost - cut, color, tip: usd(cost - cut) },
    { value: cut, color, tip: `${usd(cut)} on cut answers`, faded: true },
  ];
}

function tipOf(dot: RunDot): string {
  const cut = dot.cut > 0 ? [`${usd(dot.cut)} on cut answers`] : [];
  return [...eventLabel(dot.event), usd(dot.cost), ...cut].join(' · ');
}

/** The dearest runs of a job as bars: the cost of each, its part cut at the output limit, and the time it took. */
export function RunsChart({
  events,
  phases,
  hues,
  onPick,
}: {
  events: TraceEvent[];
  phases: TracePhase[];
  hues: Map<string, string>;
  onPick: (events: TraceEvent[]) => void;
}) {
  const all = runDots(events, hues);
  if (all.length === 0) return null;
  const rows = [...all].sort((a, b) => b.cost - a.cost).slice(0, SHOWN);
  const max = Math.max(...rows.map((r) => r.cost));
  const note =
    all.length > SHOWN ? `The ${SHOWN} dearest of ${all.length} runs, with the time each one took.` : 'Every run, with the time it took.';
  const agents = new Map(rows.map((r): [string, string] => [r.agent, r.color]));
  const legend: [string, string][] = [...agents].map(([agent, color]): [string, string] => [color, agent]);
  if (rows.some((r) => r.cut > 0)) legend.push(['var(--dim)', 'faded: spent on cut answers']);
  return (
    <Card title="Which runs cost the most?" note={note}>
      {rows.map((row) => (
        <Bar
          key={row.event.id}
          name={nameOf(row, phases)}
          parts={partsOf(row)}
          max={max}
          label={`${usd(row.cost)} · ${(row.ms / 6e4).toFixed(1)} min`}
          tip={tipOf(row)}
          onPick={() => onPick([row.event])}
        />
      ))}
      <Legend items={legend} />
    </Card>
  );
}
