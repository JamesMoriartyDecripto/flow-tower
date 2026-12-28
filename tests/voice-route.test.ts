import { describe, expect, it, vi } from 'vitest';
import { loadLibrary } from '../src/core/loader';

vi.stubGlobal('location', { search: '' }); // the store reads URL parameters at import
const { useStore } = await import('../src/app/store');
const { routeOf } = await import('../src/app/voice/route');

const { workspace: ws } = await loadLibrary(['examples/dev-squad', 'examples/db-api-playbook', 'examples/physics-notes']);
const squad = ws.towers['dev-squad/dev-squad.tower.yaml'];
const choices = [{ label: 'Triage', action: { kind: 'unknown' as const } }];

describe('voice route (#553)', () => {
  it('sends a whole fixed command to the parser even with an agent set', () => {
    useStore.setState({ workspace: ws, library: false, stack: [squad.id] });
    expect(routeOf('chiudi il file', { agent: true })).toBe('parser');
  });

  it('sends a question about the screen to the agent', () => {
    useStore.setState({ workspace: ws, library: false, stack: [squad.id] });
    expect(routeOf('che cosa fa il triage?', { agent: true })).toBe('agent');
  });

  it('takes "il primo" as a pick only while choices are pending', () => {
    expect(routeOf('il primo', { agent: true, options: choices })).toBe('pick');
    expect(routeOf('il primo', { agent: true })).not.toBe('pick');
  });

  it('sends everything to the parser when no agent is set', () => {
    expect(routeOf('che cosa fa il triage?', { agent: false })).toBe('parser');
    expect(routeOf('chiudi il file', {})).toBe('parser');
  });
});
