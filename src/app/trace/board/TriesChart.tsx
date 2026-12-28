import type { TraceEvent, TracePhase } from '../../../core/trace';
import { Card, Legend } from '../chartParts';
import { countOf, tokens } from '../words';
import { Chart, Label, Mark, NARROW, fitText } from './Chart';
import { cutCost, cutRuns, limitsOf } from './tries';

const ROW = 40;
const TOP = 22;
const TRY_H = 7;
const TRY_GAP = 9;
const MAX_ROWS = 9;

function phaseOf(event: TraceEvent, phases: TracePhase[]): string {
  return phases.find((p) => p.events.includes(event))?.name ?? '';
}

/** The tries of the runs cut at their output limit, each try a bar in its agent's hue, against the limits. */
export function TriesChart({
  events,
  phases,
  hues,
  onPick,
}: {
  events: TraceEvent[];
  phases: TracePhase[];
  hues: Map<string, string>;
  onPick: (event: TraceEvent) => void;
}) {
  const cut = cutCost(events);
  if (cut.count === 0) return null;
  const all = cutRuns(events);
  const ordered = all.length > MAX_ROWS ? [...all.filter((r) => r.lost), ...all.filter((r) => !r.lost)] : all;
  const rows = ordered.slice(0, MAX_ROWS);
  const limits = limitsOf(all);
  const max = Math.max(1, ...limits, ...rows.flatMap((r) => r.tries.map((t) => t.tokens)));
  const agents = [...new Set(rows.map((r) => r.event.run?.agent ?? ''))];
  const lostText = cut.lost === 0 ? 'none was lost' : `${cut.lost} of them were lost`;

  return (
    <Card
      title="Why were answers cut short?"
      note={`Length of each try, in tokens (pieces of words). ${countOf(cut.runs.length, 'run', 'runs')} hit ${cut.runs.length === 1 ? 'its' : 'their'} limit; ${lostText}.`}
    >
      <Chart label="Tries of the runs cut at their output limit" height={TOP + rows.length * ROW + 4}>
        {(width) => {
          const labelW = width < NARROW ? 100 : 160;
          const x0 = labelW + 8;
          const barW = Math.max(0, width - x0 - 48);
          const x = (tokensAt: number) => x0 + (tokensAt / max) * barW;
          return (
            <>
              {limits.map((at) => (
                <g key={at}>
                  <line x1={x(at)} x2={x(at)} y1={TOP} y2={TOP + rows.length * ROW} stroke="var(--error)" strokeDasharray="4 3" />
                  <Label x={x(at)} y={12} anchor="middle" text={`limit ${tokens(at)}`} />
                </g>
              ))}
              {rows.map((row, i) => {
                const y = TOP + i * ROW;
                const agent = row.event.run?.agent ?? '';
                const hue = hues.get(agent) ?? 'var(--dim)';
                const tip = [
                  ...row.tries.map((t) => `${tokens(t.tokens)} tokens${t.cut ? ', cut' : ''}`),
                  ...(row.lost ? ['lost'] : []),
                ].join('; ');
                return (
                  <Mark key={row.event.id} tip={`${agent}, ${phaseOf(row.event, phases)}: ${tip}`} onPick={() => onPick(row.event)}>
                    <Label x={4} y={y + ROW / 2 + 4} text={fitText(`${agent} · ${phaseOf(row.event, phases)}`, labelW - 8)} />
                    {row.tries.map((t, j) => {
                      const ty = y + 2 + j * TRY_GAP;
                      const w = x(t.tokens) - x0;
                      return (
                        <g key={j}>
                          <rect x={x0} y={ty} width={w} height={TRY_H} fill={hue} opacity={t.cut ? 0.45 : 1} />
                          {t.cut && <rect x={x0 + w - 5} y={ty} width={5} height={TRY_H} fill="var(--error)" />}
                        </g>
                      );
                    })}
                    {row.lost && (
                      <text x={width - 4} y={y + ROW / 2 + 4} textAnchor="end" fill="var(--error)" fontWeight={600}>
                        lost
                      </text>
                    )}
                  </Mark>
                );
              })}
            </>
          );
        }}
      </Chart>
      {ordered.length > rows.length && <p className="dim">and {countOf(ordered.length - rows.length, 'more run', 'more runs')}</p>}
      <Legend items={[...agents.map((a): [string, string] => [hues.get(a) ?? 'var(--dim)', a]), ['var(--error)', 'cut at the limit'] as [string, string]]} />
    </Card>
  );
}
