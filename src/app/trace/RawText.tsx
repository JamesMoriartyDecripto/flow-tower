import { useState, type SyntheticEvent } from 'react';
import { count } from '../../core/numbers';
import { MarkdownView } from '../hud/MarkdownView';
import { openedOf } from './opened';
import { useTrace } from './store';
import { textOf } from './texts';

type Loaded = { text: string | undefined } | 'failed';

const noOpen = () => undefined;

/** Pretty-prints a JSON body; a body that does not parse is shown as it is. */
function indented(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** A prompt or a result the trace keeps by hash: the body is asked for when the section opens. */
export function RawText({ label, hash, bytes, format, open }: { label: string; hash: string; bytes?: number; format: 'markdown' | 'json' | 'plain'; open?: boolean }) {
  const [loaded, setLoaded] = useState<Loaded>();
  const [exact, setExact] = useState(false);
  const ownTexts = useTrace((s) => openedOf(s.opened, s.job)?.texts);
  const fromFile = ownTexts !== undefined;

  function onToggle(e: SyntheticEvent<HTMLDetailsElement>) {
    if (!e.currentTarget.open || loaded) return;
    if (ownTexts) {
      setLoaded({ text: ownTexts[hash] });
      return;
    }
    textOf(hash).then(
      (text) => setLoaded({ text }),
      () => setLoaded('failed'),
    );
  }

  return (
    <details className="raw-text" open={open} onToggle={onToggle}>
      <summary>{bytes === undefined ? label : `${label} · ${count(bytes)} bytes`}</summary>
      {loaded === 'failed' && <p>The text could not be loaded.</p>}
      {loaded && loaded !== 'failed' && (loaded.text === undefined ? <p>{fromFile ? 'Left out when this timeline was saved.' : 'Prompts and results are kept for 14 days. This one is gone.'}</p> : <Body text={loaded.text} format={format} exact={exact} onExact={() => setExact(true)} />)}
    </details>
  );
}

function Body({ text, format, exact, onExact }: { text: string; format: 'markdown' | 'json' | 'plain'; exact: boolean; onExact(): void }) {
  if (format === 'json') return <pre>{indented(text)}</pre>;
  if (format === 'plain') return <pre>{text}</pre>;
  if (exact) return <pre>{text}</pre>;
  return (
    <>
      <button type="button" onClick={onExact}>Show the exact text</button>
      <MarkdownView source={text} path="" files={[]} onOpen={noOpen} />
    </>
  );
}
