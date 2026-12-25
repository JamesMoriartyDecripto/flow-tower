import type { ResolvedNode } from '../../core/types';

/** Files first, then resources with a path: the order node_files numbers them in and the viewer's tabs use. */
export const filesOf = (n: ResolvedNode) => [...n.files, ...n.resources.filter((r) => r.path && !n.files.includes(r.path)).map((r) => r.path!)];

/** The web links of a node, the resources with a url: the Files tab shows them, the viewer does not. */
export const linksOf = (n: ResolvedNode) => n.resources.filter((r) => r.url).map((r) => ({ label: r.label, kind: r.kind, url: r.url! }));

/** Opens the Files tab of the inspector. The tab may be mounting now, so the event goes out on the next frame. */
export function showFilesTab() {
  const send = () => {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('flow-tower:tab', { detail: 'files' }));
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(send);
  else setTimeout(send, 16);
}
