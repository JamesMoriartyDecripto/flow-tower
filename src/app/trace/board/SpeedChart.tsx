import type { TraceEvent } from '../../../core/trace';
import { Card, niceMax } from '../chartParts';
import { OTHER } from '../costRows';
import { callRates, rank, type ModelRates } from '../modelCalls';
import { tokens } from '../words';
import { Chart, Label, Mark } from './Chart';

const MODELS = 5;
const ROW = 72;
const LEFT = 24;
const RIGHT = 24;
const DOTS_MAX = 60;
const DOT_NOTE = 'Tokens written a second. One dot for each call; the line is the middle value.';
const BAND_NOTE = 'Tokens written a second. One dot for each call, or a band with eight calls in ten when they are many; the line is the middle value.';

function bandLow(row: ModelRates): number {
  return rank(row.rates.map((c) => c.perSecond), 0.1) ?? row.usual;
}

function bandHigh(row: ModelRates): number {
  return rank(row.rates.map((c) => c.perSecond), 0.9) ?? row.usual;
}

/** Output tokens a second for each model, one dot a call; pick opens the run of a dot. */
export function SpeedChart({
  events,
  hues,
  onPick,
}: {
  events: TraceEvent[];
  hues: Map<string, string>;
  onPick: (event: TraceEvent) => void;
}) {
  const all = callRates(events);
  const rows = all.slice(0, MODELS);
  if (rows.length === 0) return null;
  const top = niceMax(Math.max(...rows.flatMap((r) => r.rates.map((c) => c.perSecond))));
  const height = rows.length * ROW + 24;
  const banded = rows.some((r) => r.rates.length > DOTS_MAX);
  const shown = all.length > MODELS ? ` The first ${MODELS} of ${all.length} models.` : '';

  return (
    <Card title="How fast was each model?" note={(banded ? BAND_NOTE : DOT_NOTE) + shown}>
      <Chart label="Tokens written a second, by model" height={height}>
        {(width) => {
          const plotW = width - LEFT - RIGHT;
          const x = (v: number) => LEFT + (v / top) * plotW;
          return (
            <>
              {rows.map((row, i) => (
                <g key={row.model} transform={`translate(0 ${i * ROW})`}>
                  <Label x={8} y={ROW / 2 - 20} text={row.model} />
                  <line x1={x(0)} x2={x(top)} y1={ROW / 2} y2={ROW / 2} stroke="var(--dim)" strokeOpacity={0.4} />
                  {row.rates.length > DOTS_MAX ? (
                    <>
                      <rect x={x(bandLow(row))} y={ROW / 2 - 7} width={x(bandHigh(row)) - x(bandLow(row))} height={14} fill="var(--dim)" opacity={0.45} />
                      <Mark tip={`${row.model}: usually ${Math.round(row.usual)} tokens a second, over ${row.rates.length} calls`}>
                        <rect x={x(row.usual) - 2} y={ROW / 2 - 12} width={4} height={24} fill="var(--white)" />
                      </Mark>
                      <Label x={x(row.usual)} y={ROW / 2 + 26} text={String(Math.round(row.usual))} anchor="middle" />
                    </>
                  ) : (
                    <>
                      {row.rates.map((c, k) => (
                        <Mark
                          key={k}
                          tip={`${c.event.run?.agent ?? ''}: ${Math.round(c.perSecond)} tokens a second`}
                          onPick={() => onPick(c.event)}
                        >
                          <circle cx={x(c.perSecond)} cy={ROW / 2} r={5} fill={hues.get(c.event.run?.agent ?? '') ?? OTHER} fillOpacity={0.45} />
                        </Mark>
                      ))}
                      <rect x={x(row.usual) - 2} y={ROW / 2 - 12} width={4} height={24} fill="var(--white)" />
                      <Label x={x(row.usual)} y={ROW / 2 + 26} text={String(Math.round(row.usual))} anchor="middle" />
                    </>
                  )}
                </g>
              ))}
              <Label x={LEFT} y={rows.length * ROW + 16} text="0" anchor="middle" tone="dim" />
              <Label x={x(top)} y={rows.length * ROW + 16} text={tokens(top)} anchor="middle" tone="dim" />
            </>
          );
        }}
      </Chart>
    </Card>
  );
}
