import { useId } from 'react';
import type { TraceEvent, TracePhase } from '../../../core/trace';
import { ticks } from '../barModel';
import { Card, Legend, niceMax } from '../chartParts';
import { OTHER } from '../costRows';
import { phaseLabel } from '../labels';
import { spendSteps } from '../chartRows';
import { axis, clock, duration, usd } from '../time';
import { agentLanes, timeNote } from './timeModel';
import { Chart, Label, Mark, fitText } from './Chart';
import { LaneChecks, LaneNames, LaneRuns } from './TimeLanes';
import { MONEY_H, PHASE_H, frameOf, layoutOf, spendPoints } from './timeLayout';

const SECOND = 1e3;
const HATCH_MIN = 60;

/** The first chart of the board: phases, one lane per agent, the money spent and the time with nothing running. */
export function TimeChart({
  phases,
  hues,
  onPick,
}: {
  phases: TracePhase[];
  hues: Map<string, string>;
  onPick: (events: TraceEvent[]) => void;
}) {
  const hatchId = useId();
  const events = phases.flatMap((p) => p.events);
  const runs = events.filter((e) => e.run !== undefined);
  if (runs.length === 0) return null;
  const time = axis(events);
  const lanes = agentLanes(events);
  const hasCost = runs.some((e) => e.run?.cost !== undefined);
  const layout = layoutOf(lanes, hasCost);
  const steps = spendSteps(events, time, [0, 1]);
  const spendMax = niceMax(steps.at(-1)?.total ?? 0);
  const checks = events.filter((e) => e.kind === 'check' && e.run === undefined);
  const pauses = time.gaps.filter((g) => g.to - g.from >= SECOND);
  const legend: [string, string][] = [
    ...lanes.map((lane): [string, string] => [hues.get(lane.track) ?? OTHER, lane.track]),
    ...(checks.length > 0 ? [['color-mix(in srgb, var(--dim) 45%, transparent)', 'automatic checks'] as [string, string]] : []),
    ...(pauses.length > 0 ? [['var(--line-soft)', 'nothing running'] as [string, string]] : []),
    ...(runs.some((e) => e.failed) ? [['var(--error)', 'did not finish'] as [string, string]] : []),
  ];

  return (
    <Card title="What happened, and what held it up?" note={timeNote(events)} wide>
      <Chart label="What happened, and what held it up?" height={layout.height}>
        {(width) => {
          const { left, plot, at } = frameOf(width);
          const { tops, lanesBottom, moneyTop, axisY } = layout;
          const yOf = (v: number) => moneyTop + MONEY_H - (v / spendMax) * MONEY_H;
          const phaseSpans = phases
            .filter((p) => p.events.length > 0)
            .map((p) => ({
              phase: p,
              x0: at(time.x(Math.min(...p.events.map((e) => e.start)))),
              x1: at(time.x(Math.max(...p.events.map((e) => e.end)))),
            }));
          return (
            <>
              <defs>
                <pattern id={hatchId} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={3} height={6} fill="var(--line-soft)" />
                </pattern>
              </defs>
              {phaseSpans.map(({ phase, x0, x1 }, i) => (
                <g key={phase.name}>
                  <Label x={x0} y={14} text={fitText(phase.name, (phaseSpans[i + 1]?.x0 ?? at(1)) - x0)} />
                  <Mark tip={phaseLabel(phase).join(' · ')} onPick={() => onPick(phase.events)}>
                    <rect x={x0} y={26} width={Math.max(3, x1 - x0)} height={4} fill="var(--dim)" />
                  </Mark>
                </g>
              ))}
              <LaneNames lanes={lanes} tops={tops} left={left} plot={plot} />
              {pauses.map((g) => {
                const x0 = at(g.x0);
                const w = at(g.x1) - x0;
                const ms = g.to - g.from;
                return (
                  <Mark key={g.from} tip={`Nothing running for ${duration(ms)}`}>
                    <rect x={x0} y={PHASE_H} width={w} height={lanesBottom - PHASE_H} fill={`url(#${hatchId})`} />
                    {w >= HATCH_MIN && (
                      <>
                        <text x={x0 + w / 2} y={lanesBottom / 2 + PHASE_H / 2 - 2} textAnchor="middle" fill="var(--white)">
                          {duration(ms)}
                        </text>
                        <text x={x0 + w / 2} y={lanesBottom / 2 + PHASE_H / 2 + 12} textAnchor="middle" fill="var(--dim)">
                          waiting
                        </text>
                      </>
                    )}
                  </Mark>
                );
              })}
              <LaneChecks checks={checks} runs={runs} lanes={lanes} tops={tops} time={time} at={at} plot={plot} />
              <LaneRuns lanes={lanes} tops={tops} hues={hues} time={time} at={at} plot={plot} onPick={onPick} />
              {hasCost && (
                <g>
                  <Label x={at(0)} y={moneyTop - 6} text="Money spent so far" />
                  {[spendMax / 2, spendMax].map((v) => (
                    <g key={v}>
                      <line x1={at(0)} x2={at(1)} y1={yOf(v)} y2={yOf(v)} stroke="var(--line-soft)" />
                      <Label
                        x={left > 0 ? left - 6 : at(0) + 4}
                        y={yOf(v) + 4}
                        anchor={left > 0 ? 'end' : 'start'}
                        tone="dim"
                        text={usd(v)}
                      />
                    </g>
                  ))}
                  <path d={`${spendPoints(steps).map(([x, v], k) => `${k ? 'L' : 'M'}${at(x)},${yOf(v)}`).join(' ')} L${at(1)},${moneyTop + MONEY_H} L${at(0)},${moneyTop + MONEY_H} Z`} fill="var(--dim)" fillOpacity={0.3} />
                  <path d={spendPoints(steps).map(([x, v], k) => `${k ? 'L' : 'M'}${at(x)},${yOf(v)}`).join(' ')} fill="none" stroke="var(--white)" strokeWidth={2} />
                </g>
              )}
              {ticks(time, [0, 1]).map((tick, i, all) => (
                <text key={tick.t} x={at(tick.x)} y={axisY} textAnchor="middle" fill="var(--dim)">
                  {clock(tick.t, all[i - 1]?.t)}
                </text>
              ))}
            </>
          );
        }}
      </Chart>
      <Legend items={legend} />
    </Card>
  );
}
