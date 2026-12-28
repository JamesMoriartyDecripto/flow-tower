import { useEffect, useRef, useState, type ReactNode } from 'react';
import { count as formatCount } from '../../core/numbers';
import type { ResolvedNode, ResolvedPrompt, ResolvedTower } from '../../core/types';
import { Connections } from './Connections';
import { OpsInfo } from './OpsInfo';
import { findNode, useStore, useTower } from '../store';
import { NODE_STYLE } from '../theme';
import { NodeLiveInfo } from './LiveFeed';

type Tab = 'overview' | 'prompt' | 'tools' | 'files';

const TAB_HINT: Record<Tab, string> = {
  overview: 'Description, model, runtime, harness, live state and connections',
  prompt: 'System prompt with its template variables',
  tools: 'Tools this node can use (click one to jump to its node)',
  files: 'Source files, logs, scripts and dashboards',
};

/** Right-hand panel with everything known about the selected node. */
export function Inspector() {
  const tower = useTower();
  const selected = useStore((s) => s.selected);
  const node = findNode(tower, selected);
  const [tab, setTab] = useState<Tab>('overview');
  useEffect(() => setTab('overview'), [selected]);
  // Switching tabs from the keyboard keeps the focus on the (re-rendered) tab bar.
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    document.querySelector<HTMLElement>('.inspector .tabs button.on')?.focus();
  }, [tab]);
  // [ and ] (App keyboard) cycle through the tabs that have content.
  useEffect(() => {
    const onTab = (e: Event) => {
      if (!node) return;
      const open: Tab[] = ['overview', ...(node.prompt ? ['prompt' as const] : []), ...(node.tools.length ? ['tools' as const] : []), ...(node.files.length + node.resources.length ? ['files' as const] : [])];
      const detail = (e as CustomEvent<number | Tab>).detail;
      // A tab name opens that tab when the node has it; a number steps through the open tabs.
      if (typeof detail === 'string') {
        if (open.includes(detail)) setTab(detail);
        return;
      }
      refocus.current = !!document.activeElement?.closest('.inspector .tabs');
      setTab((cur) => open[(open.indexOf(cur) + detail + open.length) % open.length]);
    };
    window.addEventListener('flow-tower:tab', onTab);
    return () => window.removeEventListener('flow-tower:tab', onTab);
  }, [node]);
  if (!tower || !node) return null;

  const { select, enterTower } = useStore.getState();
  const tabs: [Tab, string, number | undefined][] = [
    ['overview', 'Overview', undefined],
    ['prompt', 'Prompt', node.prompt ? 1 : 0],
    ['tools', 'Tools', node.tools.length],
    ['files', 'Files', node.files.length + node.resources.length],
  ];

  return (
    <aside className="panel inspector">
      <header>
        <button className="close" onClick={() => select(undefined)} title="Close (Esc)">✕</button>
        <div className="chips">
          <span className="chip">{NODE_STYLE[node.type].tag}</span>
          {node.model && <span className="chip">{node.model}</span>}
          {node.status !== 'active' && <span className={`chip status-${node.status}`}>{node.status.toUpperCase()}</span>}
          {node.runtime && <span className="chip" title={node.runtime.description}>@{node.runtime.label ?? node.runtime.id}</span>}
          {node.tower && <span className="chip sub" title="This node contains its own tower: use the button below, Enter, or double-click the node">⇣ SUB-TOWER</span>}
        </div>
        <h2>{node.label}</h2>
        <div className="mono dim">{node.key}</div>
      </header>
      <nav className="tabs">
        {tabs.map(([id, label, count]) => (
          <button key={id} className={tab === id ? 'on' : ''} disabled={count === 0} onClick={() => setTab(id)} title={count === 0 ? `This node has no ${label.toLowerCase()}` : TAB_HINT[id]}>
            {label}{count ? ` ${count}` : ''}
          </button>
        ))}
      </nav>
      <div className="tabbody">
        {tab === 'overview' && <Overview node={node} tower={tower} />}
        {tab === 'prompt' && node.prompt && <Prompt prompt={node.prompt} tower={tower.id} />}
        {tab === 'tools' && <Tools node={node} tower={tower} />}
        {tab === 'files' && <Files node={node} tower={tower.id} />}
      </div>
      {node.tower && (
        <button className="btn primary enter" onClick={() => enterTower(node.tower!)} title="Open the tower inside this node (Enter or double-click the node)">
          ⇣ Enter sub-tower
        </button>
      )}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  // tabIndex -1: not a Tab stop, but arrow keys stop here so information scrolls into view.
  return <div className="section" tabIndex={-1}><span className="title">{title}</span>{children}</div>;
}

function Table({ data }: { data: Record<string, unknown> }) {
  const rows = Object.entries(data).filter(([, v]) => v !== undefined && v !== '');
  if (!rows.length) return null;
  return (
    <dl className="kv">
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Overview({ node, tower }: { node: ResolvedNode; tower: ResolvedTower }) {
  const agent = node.agent;
  return (
    <>
      <NodeLiveInfo nodeKey={node.key} />
      {node.description && <Section title="Description"><p style={{ margin: 0 }}>{node.description}</p></Section>}
      <Section title="Identity">
        <Table data={{
          type: `${node.type} — ${NODE_STYLE[node.type].hint}`,
          layer: node.layer,
          model: node.model,
          agent: agent && `${agent.name} (${agent.id})`,
          source: agent?.source,
          'sub-tower': node.tower,
        }} />
      </Section>
      <OpsInfo node={node} />
      <Connections node={node} tower={tower} />
      {node.runtime && (
        <Section title={`Runtime · ${node.runtime.kind}`}>
          <Table data={{
            id: node.runtime.id, label: node.runtime.label, host: node.runtime.host, provider: node.runtime.provider,
            region: node.runtime.region, url: node.runtime.url, ...node.runtime.meta,
          }} />
          {node.runtime.description && <p className="dim" style={{ margin: '6px 0 0' }}>{node.runtime.description}</p>}
        </Section>
      )}
      {agent && (agent.skills.length > 0 || agent.disabledTools.length > 0) && (
        <Section title="Skills and tools">
          <Table data={{ skills: agent.skills.join(', ') || undefined, 'disabled tools': agent.disabledTools.join(', ') || undefined }} />
        </Section>
      )}
      {agent && Object.keys(agent.harness).length > 0 && <Section title="Harness"><Table data={agent.harness} /></Section>}
      {Object.keys({ ...agent?.meta, ...node.meta }).length > 0 && <Section title="Meta"><Table data={{ ...agent?.meta, ...node.meta }} /></Section>}
    </>
  );
}

function Prompt({ prompt, tower }: { prompt: ResolvedPrompt; tower: string }) {
  const parts = prompt.text.split(/(\{\{\s*[\w.-]+\s*\}\})/g);
  return (
    <>
      <Section title="Prompt">
        <div className="chips" style={{ marginBottom: 10 }}>
          <span className="chip">~{formatCount(prompt.tokens)} tokens</span>
          {prompt.id && <span className="chip">registry: {prompt.id}</span>}
          {prompt.source && (
            <button className="chip clickable" onClick={() => useStore.getState().openFile({ tower, files: [prompt.source!], index: 0 })} title="Open the prompt file">
              ⧉ {prompt.source}
            </button>
          )}
        </div>
        {prompt.description && <p className="dim" style={{ marginTop: 0 }}>{prompt.description}</p>}
        {prompt.vars.length > 0 && (
          <div className="chips" style={{ marginBottom: 10 }}>
            {prompt.vars.map((v) => <span key={v} className="chip">{`{{${v}}}`}</span>)}
          </div>
        )}
      </Section>
      <div className="prompt">{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</div>
    </>
  );
}

function Tools({ node, tower }: { node: ResolvedNode; tower: ResolvedTower }) {
  const all = tower.layers.flatMap((l) => l.nodes);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (
    <Section title="Tools available to this node">
      <div className="chips">
        {node.tools.map((t) => {
          const match = all.find((n) => n.key !== node.key && (norm(n.id) === norm(t) || norm(n.label) === norm(t)));
          return match ? (
            <button key={t} className="chip clickable" onClick={() => useStore.getState().select(match.key)} title={`Go to ${match.key}`}>
              ⌖ {t}
            </button>
          ) : <span key={t} className="chip">{t}</span>;
        })}
      </div>
    </Section>
  );
}

function Files({ node, tower }: { node: ResolvedNode; tower: string }) {
  const { files, resources, missingOptional } = node;
  const local = resources.filter((r) => r.path);
  const open = (list: string[], i: number) => useStore.getState().openFile({ tower, files: list, index: i, missing: missingOptional });
  return (
    <>
      {files.length > 0 && (
        <Section title="Related files">
          <div className="filelist">
            {files.map((f, i) => missingOptional.includes(f) ? (
              // Optional and not written yet: nothing to open, and no error either. Rendered as a disabled
              // row (same element as the others) so it keeps the box and badge spacing instead of bare text.
              <button key={f} className="missing" disabled title="A run writes this file; it does not exist yet">
                <span className="ext">{(f.split('.').pop() ?? '').toUpperCase().slice(0, 4)}</span>
                <span className="name">{f}</span><span className="note dim">· not generated yet</span>
              </button>
            ) : (
              <button key={f} onClick={() => open(files, i)} title={`Open ${f}`}>
                <span className="ext">{(f.split('.').pop() ?? '').toUpperCase().slice(0, 4)}</span>
                {f}
              </button>
            ))}
          </div>
        </Section>
      )}
      {resources.length > 0 && (
        <Section title="Resources · logs, scripts, services">
          <div className="reslist">
            {resources.map((r) => r.url ? (
              // Only http(s) URLs pass schema validation, so this cannot become a javascript: link.
              <a key={r.label + r.url} href={r.url} target="_blank" rel="noopener noreferrer" title={r.url}>
                <span className="ext">{r.kind.toUpperCase()}</span>{r.label} <span className="dim">↗</span>
              </a>
            ) : (
              <button key={r.label + r.path} onClick={() => open(local.map((x) => x.path!), local.indexOf(r))} title={r.path}>
                <span className="ext">{r.kind.toUpperCase()}</span>{r.label} <span className="dim">· {r.path}</span>
              </button>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
