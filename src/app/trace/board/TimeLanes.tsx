import type { TraceEvent } from '../../../core/trace';
import { placed, type Lane } from '../barModel';
import { OTHER } from '../costRows';
import { eventLabel } from '../labels';
import { axis, duration, usd } from '../time';
import { Label, Mark, fitText } from './Chart';
import { LANE_ROW, lastRunBefore, laneHeight, rowHeight } from './timeLayout';

type Time = ReturnType<typeof axis>;

/** The run's tooltip: its event lines, then its cost when it is known, joined on one line. */
function runTip(run: TraceEvent): string {
  const lines = eventLabel(run);
  if (run.run?.cost !== undefined) lines.push(usd(run.run.cost));
  return lines.join(' · ');
}

export function LaneNames({ lanes, tops, left, plot }: { lanes: Lane[]; tops: number[]; left: number; plot: number }) {
  return (
    <>
      {lanes.map((lane, i) => (
        <g key={lane.track}>
          {left > 0 ? (
            <Label x={left - 6} y={tops[i] + rowHeight(lane) / 2 + 4} anchor="end" tone="dim" text={fitText(lane.track, left - 6)} />
          ) : (
            <Label x={0} y={tops[i] - 3} tone="dim" text={fitText(lane.track, plot)} />
          )}
        </g>
      ))}
    </>
  );
}

export function LaneRuns({
  lanes,
  tops,
  hues,
  time,
  at,
  plot,
  onPick,
}: {
  lanes: Lane[];
  tops: number[];
  hues: Map<string, string>;
  time: Time;
  at: (share: number) => number;
  plot: number;
  onPick: (events: TraceEvent[]) => void;
}) {
  return (
    <>
      {lanes.map((lane, i) =>
        [...lane.row].map(([e, row]) => {
          const p = placed(time, [0, 1], e.start, e.end);
          if (!p || !e.run) return null;
          const w = Math.max(3, p.width * plot);
          const h = rowHeight(lane) - 2;
          const y = tops[i] + (lane.n === 1 ? 0 : row * LANE_ROW);
          const hue = hues.get(e.run.agent) ?? OTHER;
          const label = e.failed ? fitText('did not finish', w - 6) : fitText(e.title, w - 6);
          const shown = e.failed ? label.startsWith('did') : label.length >= 6;
          return (
            <Mark key={`${i}-${row}-${e.start}`} tip={runTip(e)} onPick={() => onPick([e])}>
              <rect
                x={at(p.left)}
                y={y + 1}
                width={w}
                height={h}
                rx={3}
                fill={hue}
                fillOpacity={e.failed ? 0.25 : undefined}
                stroke={e.failed ? 'var(--error)' : undefined}
                strokeWidth={e.failed ? 2.5 : undefined}
              />
              {shown && (
                <text x={at(p.left) + 3} y={y + 1 + h / 2 + 4} fill={e.failed ? 'var(--white)' : '#07162e'}>
                  {label}
                </text>
              )}
            </Mark>
          );
        }),
      )}
    </>
  );
}

export function LaneChecks({
  checks,
  runs,
  lanes,
  tops,
  time,
  at,
  plot,
}: {
  checks: TraceEvent[];
  runs: TraceEvent[];
  lanes: Lane[];
  tops: number[];
  time: Time;
  at: (share: number) => number;
  plot: number;
}) {
  const laneOf = (e: TraceEvent) => lanes.findIndex((l) => l.row.has(e));
  return (
    <>
      {checks.map((check) => {
        const run = lastRunBefore(runs, check);
        const i = run ? laneOf(run) : -1;
        const p = placed(time, [0, 1], check.start, check.end);
        if (i < 0 || !p) return null;
        const failed = check.failed === true;
        return (
          <Mark key={check.start} tip={`Automatic check: ${failed ? 'failed' : 'passed'} · ${duration(check.end - check.start)}`}>
            <rect
              x={at(p.left)}
              y={tops[i]}
              width={Math.max(3, p.width * plot)}
              height={laneHeight(lanes[i])}
              fill={failed ? 'var(--error)' : 'color-mix(in srgb, var(--dim) 45%, transparent)'}
              fillOpacity={failed ? 0.6 : undefined}
            />
          </Mark>
        );
      })}
    </>
  );
}
