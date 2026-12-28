import { usd } from '../time';
import type { spendSteps } from '../chartRows';
import { Label } from './Chart';
import { MONEY_H, spendPoints } from './timeLayout';

/** The money spent so far: a stepped area with its line, and two guide lines at half and full spend. */
export function TimeMoney({
  steps,
  spendMax,
  moneyTop,
  left,
  at,
}: {
  steps: ReturnType<typeof spendSteps>;
  spendMax: number;
  moneyTop: number;
  left: number;
  at: (share: number) => number;
}) {
  const yOf = (v: number) => moneyTop + MONEY_H - (v / spendMax) * MONEY_H;
  const line = spendPoints(steps)
    .map(([x, v], k) => `${k ? 'L' : 'M'}${at(x)},${yOf(v)}`)
    .join(' ');
  const base = moneyTop + MONEY_H;
  return (
    <g>
      <Label x={at(0)} y={moneyTop - 16} text="Money spent so far" />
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
      <path d={`${line} L${at(1)},${base} L${at(0)},${base} Z`} fill="var(--dim)" fillOpacity={0.3} />
      <path d={line} fill="none" stroke="var(--white)" strokeWidth={2} />
    </g>
  );
}
