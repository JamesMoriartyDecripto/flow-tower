import { useId } from 'react';
import type { TraceEvent, TracePhase } from '../../../core/trace';
import { placed, ticks } from '../barModel';
import { Card, Legend, niceMax } from '../chartParts';
import { eventLabel, phaseLabel } from '../labels';
import { spendSteps } from '../chartRows';
import { axis, clock, duration, usd } from '../time';
import { agentLanes, timeNote } from './timeModel';
import { Chart, Label, Mark, fitText } from './Chart';
import { LANE_ROW, MONEY_H, PHASE_H, frameOf, laneHeight, lastRunBefore, layoutOf, rowHeight, spendPoints } from './timeLayout';

const SECOND = 1e3;
const HATCH_MIN = 60;

/** The run's tooltip: its event lines, then its cost when it is known, joined on one line. */
function runTip(run: TraceEvent): string {
  const lines = eventLabel(run);
  if (run.run?.cost !== undefined) lines.push(usd(run.run.cost));
  return lines.join(' · ');
}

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
    ...lanes.map((lane): [string, string] => [hues.get(lane.track) ?? 'var(--dim)', lane.track]),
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
          const laneOf = (e: TraceEvent) => lanes.findIndex((l) => l.row.has(e));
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
              {lanes.map((lane, i) => (
                <g key={lane.track}>
                  {left > 0 ? (
                    <Label x={left - 6} y={tops[i] + rowHeight(lane) / 2 + 4} anchor="end" tone="dim" text={fitText(lane.track, left - 6)} />
                  ) : (
                    <Label x={0} y={tops[i] - 3} tone="dim" text={fitText(lane.track, plot)} />
                  )}
                </g>
              ))}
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
              {lanes.map((lane, i) =>
                [...lane.row].map(([e, row]) => {
                  const p = placed(time, [0, 1], e.start, e.end);
                  if (!p || !e.run) return null;
                  const w = Math.max(3, p.width * plot);
                  const h = rowHeight(lane) - 2;
                  const y = tops[i] + (lane.n === 1 ? 0 : row * LANE_ROW);
                  const hue = hues.get(e.run.agent) ?? 'var(--dim)';
                  const label = e.failed ? fitText('did not finish', w - 6) : fitText(e.title, w - 6);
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
                      {label.length >= 6 && (
                        <text x={at(p.left) + 3} y={y + 1 + h / 2 + 4} fill="#07162e">
                          {label}
                        </text>
                      )}
                    </Mark>
                  );
                }),
              )}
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
