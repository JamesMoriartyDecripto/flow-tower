import type { TraceRun, TraceText } from '../../core/trace';
import { RawText } from './RawText';
import { countOf } from './words';

function Body({ label, text, format }: { label: string; text: TraceText; format: 'markdown' | 'json' }) {
  return <RawText label={label} hash={text.hash} bytes={text.size} format={format} />;
}

/** A run's record as logged: its inputs, its report, each tool call as sent and answered, and what the model said between calls. */
export function RawEvent({ run }: { run: TraceRun }) {
  const tools = run.steps.filter((s) => s.kind === 'tool');
  const reasons = run.steps.flatMap((s) => (s.kind === 'call' && s.output ? [s.output] : []));
  return (
    <>
      <h3>Raw</h3>
      {run.inputs.map(({ name, text }) => (
        <Body key={name} label={name} text={text} format="markdown" />
      ))}
      {run.report && <Body label="Report" text={run.report} format="markdown" />}
      <h4>{countOf(tools.length, 'tool call', 'tool calls')}</h4>
      {tools.map((s, i) => (
        <div key={i} className="row">
          <p>
            <b>
              {i + 1}. {s.name}
              {s.target ? ` ${s.target}` : ''}
            </b>
            {s.failed && <span className="err"> failed</span>}
          </p>
          {s.input && <Body label="Sent" text={s.input} format="json" />}
          {s.output && <Body label="Answer" text={s.output} format="markdown" />}
          {s.cut && <p className="dim">This result was cut when it was logged.</p>}
        </div>
      ))}
      {reasons.length > 0 && (
        <>
          <h4>Reasons it stated</h4>
          {reasons.map((text, i) => (
            <Body key={i} label={`Reason ${i + 1}`} text={text} format="markdown" />
          ))}
        </>
      )}
    </>
  );
}
