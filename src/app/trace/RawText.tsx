import { useState, type SyntheticEvent } from 'react';
import { count } from '../../core/numbers';
import { MarkdownView } from '../hud/MarkdownView';
import { openedOf } from './opened';
import { useTrace } from './store';
import { asYaml, textOf } from './texts';

type Loaded = { text: string | undefined } | 'failed';
export type Format = 'markdown' | 'plain';

const noOpen = () => undefined;

/** A prompt or a result the trace keeps by hash: the body is asked for when the section opens. */
export function RawText({ label, hash, bytes, format, open }: { label: string; hash: string; bytes?: number; format: Format; open?: boolean }) {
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
      {loaded && loaded !== 'failed' && (loaded.text === undefined ? <p>{fromFile ? 'Left out when this timeline was saved.' : 'Prompts and results are kept for 14 days. This one is gone.'}</p> : <Body text={loaded.text} format={format} exact={exact} setExact={setExact} />)}
    </details>
  );
}

function Body({ text, format, exact, setExact }: { text: string; format: Format; exact: boolean; setExact(exact: boolean): void }) {
  const yaml = asYaml(text);
  if (yaml === undefined && format === 'plain') return <pre>{text}</pre>;
  if (exact) {
    return (
      <>
        <button type="button" onClick={() => setExact(false)}>Show the formatted text</button>
        <pre>{text}</pre>
      </>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setExact(true)}>Show the exact text</button>
      {yaml !== undefined ? <pre>{yaml}</pre> : <MarkdownView source={text} path="" files={[]} onOpen={noOpen} />}
    </>
  );
}
