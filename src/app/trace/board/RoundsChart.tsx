import type { TraceEvent, TracePhase } from '../../../core/trace';
import { Card, Legend } from '../chartParts';
import { reviewRounds, type ReviewRound, type Objection } from '../chartRows';
import { countOf, costText, outcomeLine } from '../words';
import { Chart, Label, Mark, NARROW, fitText } from './Chart';

const STEP = 34;
const RADIUS = 13;
const BAR = 9;
const RIGHT_ROOM = 110;
const SHOWN = 6;

function leftWidth(width: number): number {
  return width >= NARROW ? 116 : 88;
}

function perLine(width: number): number {
  return Math.max(1, Math.floor((width - leftWidth(width) - RIGHT_ROOM) / STEP));
}

function lineCount(round: ReviewRound, width: number): number {
  return Math.max(1, Math.ceil(round.objections.length / perLine(width)));
}

function rowHeight(round: ReviewRound, width: number): number {
  return lineCount(round, width) * STEP + 4 + BAR + 12;
}

function rowTops(rounds: ReviewRound[], width: number): number[] {
  const heights = rounds.map((round) => rowHeight(round, width));
  return heights.map((_, i) => heights.slice(0, i).reduce((sum, h) => sum + h, 0));
}

function objectionTip({ finding }: Objection): string {
  const head = `${finding.severity}, ${finding.file}: ${finding.what}`.slice(0, 200);
  return `${head} · ${outcomeLine(finding)}`;
}

function roundRow(round: ReviewRound, top: number, width: number, max: number, onPick: (runs: TraceEvent[]) => void) {
  const left = leftWidth(width);
  const per = perLine(width);
  const fixed = round.objections.filter((o) => o.finding.outcome === 'fixed').length;
  const outcome = round.objections.length === 0 ? 'no objection' : fixed > 0 ? `${fixed} fixed` : 'none fixed';
  const barY = top + lineCount(round, width) * STEP + 4;
  const barWidth = max > 0 ? ((round.cost.known ?? 0) / max) * (width - left - RIGHT_ROOM) : 0;
  return (
    <g>
      <Label x={8} y={top + 14} text={fitText(round.name, left - 16)} strong />
      <Label x={8} y={top + 30} text={costText(round.cost)} tone="dim" />
      <Label x={width - 4} y={top + 14} text={outcome} anchor="end" />
      {round.lost > 0 && (
        <text x={width - 4} y={top + 30} textAnchor="end" fill="var(--error)">
          {`${countOf(round.lost, 'answer', 'answers')} lost`}
        </text>
      )}
      {round.objections.map((objection, i) => {
        const cx = left + STEP / 2 + (i % per) * STEP;
        const cy = top + Math.floor(i / per) * STEP + STEP / 2;
        const fixedOne = objection.finding.outcome === 'fixed';
        return (
          <Mark key={objection.finding.id} tip={objectionTip(objection)} onPick={() => onPick([objection.event])}>
            <circle
              cx={cx}
              cy={cy}
              r={RADIUS}
              fill={fixedOne ? 'var(--live-done)' : 'none'}
              stroke={fixedOne ? undefined : 'var(--dim)'}
              strokeWidth={fixedOne ? undefined : 2.5}
            />
            <text x={cx} y={cy + 5} textAnchor="middle" fontWeight={600} fill={fixedOne ? 'var(--bg)' : 'var(--white)'}>
              {objection.finding.severity[0].toUpperCase()}
            </text>
          </Mark>
        );
      })}
      <Mark tip={`${round.name}: ${costText(round.cost)}`} onPick={() => onPick(round.runs)}>
        <rect x={left} y={barY} width={barWidth} height={BAR} fill="var(--dim)" />
      </Mark>
    </g>
  );
}

/** The review rounds of a job, each with its objections as circles and its cost as a bar; the last six when there are more. */
export function RoundsChart({ phases, onPick }: { phases: TracePhase[]; onPick: (runs: TraceEvent[]) => void }) {
  const all = reviewRounds(phases);
  if (all.length === 0) return null;
  const rounds = all.slice(-SHOWN);
  const max = Math.max(0, ...rounds.map((round) => round.cost.known ?? 0));
  const note = `One circle for each objection: H high, M medium, L low. The bar is what the round cost.${
    all.length > SHOWN ? ` The last ${SHOWN} of ${all.length} rounds.` : ''
  }`;
  return (
    <Card title="What did each review round give?" note={note}>
      <Chart label="What did each review round give?" height={(width) => rounds.reduce((sum, r) => sum + rowHeight(r, width), 0)}>
        {(width) => {
          const tops = rowTops(rounds, width);
          return rounds.map((round, i) => <g key={i}>{roundRow(round, tops[i], width, max, onPick)}</g>);
        }}
      </Chart>
      <Legend
        items={[
          ['var(--live-done)', 'fixed'],
          ['var(--dim)', 'not fixed'],
          ['var(--dim)', 'cost of the round'],
        ]}
      />
    </Card>
  );
}
