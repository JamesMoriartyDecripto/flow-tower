import type { TraceEvent } from '../../../core/trace';
import { Bar, Card } from '../chartParts';
import { toneCounts } from '../stats';
import { failedTargets, topTools } from '../workRows';

const SHOWN_TARGETS = 3;
const REPEATED = 2;

function failedMost(events: TraceEvent[]): string {
  const targets = failedTargets(events)
    .filter((t) => t.times >= REPEATED)
    .slice(0, SHOWN_TARGETS);
  return targets.length === 0 ? '' : ` Failed most: ${targets.map((t) => `${t.target} ${t.times} times`).join(', ')}.`;
}

/** The tools the runs used, each as a bar of its calls with the failed ones apart, and the targets that failed most. */
export function ToolsChart({ events, onPick }: { events: TraceEvent[]; onPick: (events: TraceEvent[]) => void }) {
  const tools = topTools(events);
  if (tools.length === 0) return null;
  const counts = toneCounts(events);
  const failed = counts.fail;
  const calls = counts.read + counts.edit + counts.check + counts.fail;
  const note = failed === 0 ? 'No call failed.' : `${failed} of ${calls} calls failed.${failedMost(events)}`;
  const max = Math.max(...tools.map((t) => t.calls));
  return (
    <Card title="Which tools, and did they fail?" note={note}>
      {tools.map((tool) => {
        const name = tool.name.replace(/_/g, ' ');
        const failedText = tool.failed > 0 ? `, ${tool.failed} failed` : '';
        return (
          <Bar
            key={tool.name}
            name={name}
            parts={[
              { value: tool.calls - tool.failed, color: 'var(--dim)', tip: `${name}: ${tool.calls - tool.failed} went well` },
              { value: tool.failed, color: 'var(--error)', tip: `${name}: ${tool.failed} failed` },
            ]}
            max={max}
            label={`${tool.calls}${failedText}`}
            tip={`${name}: ${tool.calls} calls${failedText}`}
            onPick={() => onPick(tool.failed > 0 ? tool.failedRuns : tool.runs)}
          />
        );
      })}
    </Card>
  );
}
