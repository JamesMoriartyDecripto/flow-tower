import { useEffect, useRef } from 'react';
import { count } from '../../core/numbers';
import type { TraceEvent, TraceFinding, TraceRun, TraceStep } from '../../core/trace';
import { findNode, useStore, useTower } from '../store';
import { RawEvent } from './RawEvent';
import { RawText } from './RawText';
import { TONE } from './tones';
import { clock, duration, usd } from './time';
import { toneOf, toolsOf, type Mark } from './view';
import { outcomeLine } from './words';
import { useTrace } from './store';

const LEGEND: [Mark, string][] = [
  ['read', 'read / search'],
  ['edit', 'edit / write'],
  ['check', 'check'],
  ['fail', 'failed'],
];

function RunFigures({ event, run }: { event: TraceEvent; run: TraceRun }) {
  const cached = run.inputTokens && run.cachedTokens !== undefined ? `${Math.round((100 * run.cachedTokens) / run.inputTokens)}%` : 'unknown';
  const rows: [string, string][] = [
    ['Duration', duration(event.end - event.start)],
    ['Cost', usd(run.cost)],
    ['Model calls', String(run.calls)],
    ['Input tokens', run.inputTokens === undefined ? 'unknown' : count(run.inputTokens)],
    ['Input cached', cached],
  ];
  return (
    <dl className="figures">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Finding({ finding }: { finding: TraceFinding }) {
  return (
    <div className="row">
      <p>
        <b>{finding.severity}</b> {finding.what}
      </p>
      {finding.file && <p className="dim">{finding.file}</p>}
      {finding.why && <p className="dim">Why: {finding.why}</p>}
      {finding.fix && <p className="dim">Suggested fix: {finding.fix}</p>}
      <p className="dim">{finding.outcome ? outcomeLine(finding) : 'No outcome recorded'}</p>
    </div>
  );
}

function ShowInTower({ node }: { node: string }) {
  return (
    <p>
      <button
        type="button"
        onClick={() => {
          useStore.getState().select(node);
          void useTrace.getState().goTo('tower');
        }}
      >
        Show in the tower
      </button>
    </p>
  );
}

function RunBody({ event, run }: { event: TraceEvent; run: TraceRun }) {
  const tools = toolsOf(event);
  const onScreen = findNode(useTower(), run.node);
  const alone = useTrace((s) => s.alone);
  return (
    <>
      {event.failed && <p className="err">Did not finish: {run.outcome ?? 'no reason recorded'}</p>}
      {!alone && onScreen && run.node && <ShowInTower node={run.node} />}
      <RunFigures event={event} run={run} />
      {tools.length > 0 && (
        <>
          <h3>What it did, in order</h3>
          <div className="strip">
            {tools.map((s, i) => (
              <i key={i} title={`${i + 1}. ${s.name}${s.target ? ` ${s.target}` : ''}`} style={{ backgroundColor: TONE[toneOf(s)] }} />
            ))}
          </div>
          <p className="legend-key">
            {LEGEND.map(([mark, label]) => (
              <span key={mark}>
                <i style={{ backgroundColor: TONE[mark] }} />
                {label}
              </span>
            ))}
          </p>
        </>
      )}
      {run.files.length > 0 && (
        <>
          <h3>Files it edited</h3>
          {run.files.map((file) => (
            <p key={file} className="row">
              {file}
            </p>
          ))}
        </>
      )}
      {run.findings.length > 0 && (
        <>
          <h3>Findings</h3>
          {run.findings.map((finding) => (
            <Finding key={finding.id} finding={finding} />
          ))}
        </>
      )}
      <RawEvent run={run} />
    </>
  );
}

function CallDetails({ step }: { step: TraceStep | undefined }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  if (!step) return <p>The texts of this call were not kept.</p>;
  return (
    <section ref={ref}>
      <h3>This call</h3>
      <p>
        <b>{step.name}</b>
        {step.target ? ` ${step.target}` : ''}
      </p>
      <p className="dim">
        {clock(step.start)} · took {duration(step.end - step.start)}
      </p>
      {step.failed && <p className="err">Failed</p>}
      {step.input && <RawText label="Sent" hash={step.input.hash} bytes={step.input.size} format="json" open />}
      {step.output && <RawText label="Answer" hash={step.output.hash} bytes={step.output.size} format="markdown" open />}
      {!step.input && !step.output && <p>The texts of this call were not kept.</p>}
    </section>
  );
}

/** One event of a job: a model run in full, or any other event's title, time, commit and note. */
export function EventDetails({ event }: { event: TraceEvent }) {
  const { run } = event;
  const call = useTrace((s) => s.call);
  return (
    <>
      <h2>{run ? run.agent : event.title}</h2>
      {run && <p>{event.title}</p>}
      <p className="dim">
        {clock(event.start)}
        {event.commit && ` · ${event.commit}`}
      </p>
      {event.url && (
        <p>
          <a href={event.url} target="_blank" rel="noopener noreferrer">
            Open
          </a>
        </p>
      )}
      {run && call !== undefined && <CallDetails key={call} step={run.steps[call]} />}
      {run ? <RunBody event={event} run={run} /> : event.note && <p>{event.note}</p>}
      {!run && event.text && <RawText label="Output" hash={event.text.hash} bytes={event.text.size} format="plain" />}
    </>
  );
}
