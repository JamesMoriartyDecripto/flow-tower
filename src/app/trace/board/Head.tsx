import { useState } from 'react';
import type { TraceEvent, TraceJob, TracePhase } from '../../../core/trace';
import { openItems } from '../judge';
import type { Comparison } from '../normal';
import { jobLabel, jobPlace } from '../words';
import { hasNode, type TowerShape } from '../NodeTable';
import { headline } from './headline';
import { improvements } from './improve';
import './board.css';

const SHOWN = 3;

interface HeadProps {
  job: TraceJob;
  phases: TracePhase[];
  /** Whether the range in view is only a part of the job. */
  partial: boolean;
  /** Undefined when the earlier jobs of this tower are not loaded. */
  comparison: Comparison | undefined;
  onPick: (events: TraceEvent[]) => void;
  onNode: (node: string) => void;
  tower: TowerShape | undefined;
}

/** The head of the board: the job's verdict on the left, what to improve on the right. */
export function Head({ job, phases, partial, comparison, onPick, onNode, tower }: HeadProps) {
  const [more, setMore] = useState(false);
  const word = headline(job, comparison);
  const items = openItems(job);
  const improve = improvements(phases);
  const shown = more ? improve : improve.slice(0, SHOWN);
  const numbered = job.job !== undefined && /^\d+$/.test(job.job);
  return (
    <section className="head" aria-label="Answers">
      <div className="head-left">
        <p className="dim">
          {jobPlace(job)}
          {numbered && ` #${job.job}`}
        </p>
        <h1>{job.title ?? jobLabel(job)}</h1>
        <p className="answer">
          <span className={`answer-word ${word.tone}`}>{word.word}</span> {word.line}
        </p>
        {word.note && <p className="dim">{word.note}</p>}
        {partial && <p className="dim">This speaks of the whole job, not only the range in view.</p>}
        {items.map((item) => (
          <button key={item.text} className="row" onClick={() => onPick(item.events)}>
            {item.text}
          </button>
        ))}
      </div>
      <div className="head-right">
        <h2 className="title">What to improve</h2>
        {improve.length === 0 ? (
          <p className="dim">Nothing here needs a change, by these rules.</p>
        ) : (
          <ol>
            {shown.map((item) => (
              <li key={item.text}>
                {item.events.length > 0 ? (
                  <button className="row strong" onClick={() => onPick(item.events)}>
                    {item.text}
                  </button>
                ) : (
                  <b>{item.text}</b>
                )}
                <p className="dim">{item.why}</p>
                {item.node !== undefined && hasNode(tower, item.node) && (
                  <button className="link" onClick={() => onNode(item.node!)}>Open {item.node} in the tower</button>
                )}
              </li>
            ))}
          </ol>
        )}
        {!more && improve.length > SHOWN && <button className="link" onClick={() => setMore(true)}>Show {improve.length - SHOWN} more</button>}
      </div>
    </section>
  );
}
