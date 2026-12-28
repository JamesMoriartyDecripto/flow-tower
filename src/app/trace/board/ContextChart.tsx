import type { TraceEvent } from '../../../core/trace';
import { Card, niceMax } from '../chartParts';
import { OTHER } from '../costRows';
import { cachedShare, contextLines, type ContextLine } from '../modelCalls';
import { tokens } from '../words';
import { Chart, Label, Mark } from './Chart';

const SHOWN = 40;
const HEIGHT = 270;
const LEFT = 48;
const TOP = 16;
const BOTTOM = HEIGHT - 30;
const TITLE_ROOM = 150;

function lastOf(line: ContextLine): number {
  return line.points.at(-1) ?? 0;
}

/** The context each run sent with every call, the largest last call marked; pick opens the run. */
export function ContextChart({
  events,
  hues,
  onPick,
}: {
  events: TraceEvent[];
  hues: Map<string, string>;
  onPick: (event: TraceEvent) => void;
}) {
  const all = contextLines(events);
  if (all.length === 0) return null;
  const lines = [...all].sort((a, b) => lastOf(b) - lastOf(a)).slice(0, SHOWN);
  const share = cachedShare(lines[0].event);
  const cacheNote = share === undefined ? '' : ` In the largest, ${Math.round(share * 100)}% came from the cache.`;
  const scope = all.length > SHOWN ? `the ${SHOWN} largest of ${all.length} runs` : `the ${all.length} runs with 3 calls or more`;
  const calls = Math.max(...lines.map((l) => l.points.length));
  const top = niceMax(Math.max(...lines.flatMap((l) => l.points)));

  return (
    <Card title="How much did the context grow?" note={`Tokens sent at each call, for ${scope}.${cacheNote}`}>
      <Chart label="Tokens sent at each call" height={HEIGHT}>
        {(width) => {
          const plotW = width - LEFT - 12;
          const x = (i: number) => LEFT + (i / (calls - 1)) * plotW;
          const y = (v: number) => BOTTOM - (v / top) * (BOTTOM - TOP);
          const labelY = (lineY: number) => (lineY - 10 >= TOP ? lineY - 10 : lineY + 14);
          return (
            <>
              {[0, top / 2, top].map((v) => (
                <g key={v}>
                  <line x1={LEFT} x2={width - 12} y1={y(v)} y2={y(v)} stroke="var(--dim)" strokeOpacity={0.3} />
                  <Label x={LEFT - 6} y={y(v) + 4} text={tokens(v)} anchor="end" tone="dim" />
                </g>
              ))}
              <Label x={LEFT} y={HEIGHT - 8} text="first call" tone="dim" />
              <Label x={width - 12} y={HEIGHT - 8} text={`call ${calls}`} anchor="end" tone="dim" />
              {lines.map((line, k) => {
                const run = line.event.run;
                const agent = run?.agent ?? '';
                const hue = k === 0 ? (hues.get(agent) ?? OTHER) : 'var(--dim)';
                const path = line.points.map((v, i) => `${x(i)},${y(v)}`).join(' ');
                const end = line.points.length - 1;
                const endX = x(end);
                const inside = endX + 6 + TITLE_ROOM > width;
                return (
                  <Mark
                    key={line.event.id}
                    tip={`${agent}, ${line.event.title}: ${tokens(lastOf(line))} tokens at the last of ${line.points.length} calls`}
                    onPick={() => onPick(line.event)}
                  >
                    <polyline
                      points={path}
                      fill="none"
                      stroke={hue}
                      strokeWidth={k === 0 ? 3.5 : 1.8}
                      strokeOpacity={k === 0 ? 1 : 0.6}
                    />
                    <polyline points={path} fill="none" stroke="transparent" strokeWidth={10} />
                    {k === 0 && (
                      <Label
                        x={inside ? endX - 6 : endX + 6}
                        y={labelY(y(lastOf(line)))}
                        text={`${line.event.title} ${tokens(lastOf(line))}`}
                        anchor={inside ? 'end' : 'start'}
                      />
                    )}
                  </Mark>
                );
              })}
            </>
          );
        }}
      </Chart>
    </Card>
  );
}
