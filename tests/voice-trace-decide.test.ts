import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TraceJob } from '../src/core/trace';
import type { TourDeps } from '../src/app/voice/tour';

/** The decision model in Trace and Analysis: a sure step runs, an unsure one or a question goes to the agent. */
describe('decision model in Trace (#529)', () => {
  let decide: typeof import('../src/app/voice/decide');
  let calls: { url: string; body: Record<string, unknown> }[];
  let answer: () => Response;

  const job = {
    id: 'j', source: 's', phases: [
      { name: 'Build', kind: 'work', events: [
        { id: 'e1', run: { agent: 'coder' } },
        { id: 'e2', run: { agent: 'coder' } },
        { id: 'e3', who: 'person' },
      ] },
      { name: 'Test', kind: 'review', events: [{ id: 'e4', run: { agent: 'reviewer' } }] },
    ],
  } as unknown as TraceJob;

  beforeAll(async () => {
    vi.stubGlobal('location', { search: '' });
    decide = await import('../src/app/voice/decide');
  });

  beforeEach(() => {
    calls = [];
    answer = () => Response.json({});
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(init.body as string) as Record<string, unknown> });
      return answer();
    });
  });

  const decision = (action: string, target: string, p: number) => {
    answer = () => Response.json({ action, target, p, model: 'd' });
  };

  describe('decideTrace', () => {
    it('runs a sure go_to_phase without the agent, and the phase it names', async () => {
      decision('go_to_phase', 'phase_2', 0.9);
      const verdict = await decide.decideTrace('vai alla fase test', job, 0.7);
      expect(verdict.act).toEqual({ kind: 'trace', op: 'phase', index: 1 });
    });

    it('gives no action for an unsure go_to_phase, which is still logged', async () => {
      decision('go_to_phase', 'phase_2', 0.5);
      const verdict = await decide.decideTrace('vai alla fase test', job, 0.7);
      expect(verdict.act).toBeUndefined();
      expect(verdict.log).toMatchObject({ action: 'go_to_phase', target: 'phase_2', p: 0.5 });
    });

    it('drops an ignore after the app spoke only at 0.97 or more', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
      decide.rememberReply('Il build è durato due minuti');
      decision('ignore', 'none', 0.83);
      expect((await decide.decideTrace('ok grazie', job, 0.7)).ignore).toBeUndefined();
      decision('ignore', 'none', 0.9);
      expect((await decide.decideTrace('ok grazie', job, 0.7)).ignore).toBeUndefined();
      decision('ignore', 'none', 0.98);
      expect((await decide.decideTrace('ok grazie', job, 0.7)).ignore).toBe(true);
    });

    it('drops an ignore without a recent answer from 0.9, not below', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T10:05:00Z'));
      decision('ignore', 'none', 0.85);
      expect((await decide.decideTrace('ok grazie', job, 0.7)).ignore).toBeUndefined();
      decision('ignore', 'none', 0.95);
      expect((await decide.decideTrace('ok grazie', job, 0.7)).ignore).toBe(true);
    });

    it('gives no action for ask_agent, so the agent answers', async () => {
      decision('ask_agent', 'none', 0.95);
      const verdict = await decide.decideTrace('quanto è durato il build?', job, 0.7);
      expect(verdict.act).toBeUndefined();
    });

    it('gives no action for a phase that does not exist', async () => {
      decision('go_to_phase', 'phase_9', 0.95);
      expect((await decide.decideTrace('vai alla fase nove', job, 0.7)).act).toBeUndefined();
    });

    it('gives no action for a role that does not exist, and gives the role that does', async () => {
      decision('only_role', 'role_ghost', 0.95);
      expect((await decide.decideTrace('mostra solo ghost', job, 0.7)).act).toBeUndefined();
      decision('only_role', 'role_reviewer', 0.95);
      expect((await decide.decideTrace('mostra solo il reviewer', job, 0.7)).act).toEqual({ kind: 'trace', op: 'only_role', role: 'reviewer' });
    });

    it('sends the request with space trace and the job targets', async () => {
      decision('pause', 'none', 0.95);
      await decide.decideTrace('pausa', job, 0.7);
      expect(calls[0].url).toBe('/api/voice/decide');
      expect(calls[0].body).toMatchObject({ space: 'trace', heard: 'pausa' });
      expect(calls[0].body.targets).toMatchObject({ phase_1: expect.any(String), role_reviewer: expect.any(String) });
    });

    it('names each phase with its runs and each role of the job', async () => {
      decision('pause', 'none', 0.95);
      await decide.decideTrace('pausa', job, 0.7);
      expect(calls[0].body.targets).toEqual({
        none: 'No phase or role is named or described',
        phase_1: 'Phase 1: Build, 2 runs',
        phase_2: 'Phase 2: Test, 1 runs',
        role_person: 'Role "person"',
        role_coder: 'Role "coder"',
        role_reviewer: 'Role "reviewer"',
      });
    });

    it('runs open, library and mic-off from Trace as the tower does', async () => {
      decision('open_trace', 'none', 0.95);
      expect((await decide.decideTrace('apri la timeline', job, 0.7)).act).toEqual({ kind: 'space', space: 'trace' });
      decision('open_analysis', 'none', 0.95);
      expect((await decide.decideTrace('apri l analisi', job, 0.7)).act).toEqual({ kind: 'space', space: 'analysis' });
      decision('open_tower', 'none', 0.95);
      expect((await decide.decideTrace('torna alla torre', job, 0.7)).act).toEqual({ kind: 'space', space: 'tower' });
      decision('library', 'none', 0.95);
      expect((await decide.decideTrace('torna alla libreria', job, 0.7)).act).toEqual({ kind: 'library' });
      decision('mic_off', 'none', 0.95);
      expect((await decide.decideTrace('spegni il microfono', job, 0.7)).act).toEqual({ kind: 'mic-off' });
    });
  });

  describe('execute in Trace', () => {
    it('shows only the chosen role, then every role again', async () => {
      const { loadLibrary } = await import('../src/core/loader');
      const { workspace } = await loadLibrary(['examples/dev-squad']);
      const { useStore } = await import('../src/app/store');
      const { useTrace } = await import('../src/app/trace/store');
      const { execute } = await import('../src/app/voice/actions');
      useStore.setState({ workspace });
      useTrace.setState({ job, hidden: new Set() });
      const deps = { stop: () => undefined, tour: {} as TourDeps };
      execute({ kind: 'trace', op: 'only_role', role: 'reviewer' }, deps);
      expect([...useTrace.getState().hidden].sort()).toEqual(['coder', 'person']);
      expect(execute({ kind: 'trace', op: 'all_roles' }, deps)).toBe('Whole job');
      expect(useTrace.getState().hidden.size).toBe(0);
    });

    it('leaves Trace for the tower on a tower action said from the library', async () => {
      const { useStore } = await import('../src/app/store');
      const { useTrace } = await import('../src/app/trace/store');
      const { execute } = await import('../src/app/voice/actions');
      useStore.setState({ library: true });
      useTrace.setState({ space: 'trace', job });
      const deps = { stop: () => undefined, tour: {} as TourDeps };
      execute({ kind: 'types' }, deps);
      expect(useTrace.getState().space).toBe('tower');
      useStore.setState({ library: false });
    });
  });

  describe('toTraceAction', () => {
    const names = { phases: [{ name: 'Build', runs: 2 }, { name: 'Test', runs: 1 }], roles: ['person', 'coder', 'reviewer'] };
    const act = (action: string, target: string) => decide.toTraceAction({ action, target, p: 1 } as Parameters<typeof decide.toTraceAction>[0], names);

    it('maps the playback and step actions to their trace ops', () => {
      expect(act('next', 'none')).toEqual({ kind: 'trace', op: 'next' });
      expect(act('replay', 'none')).toEqual({ kind: 'trace', op: 'replay' });
      expect(act('whole_job', 'none')).toEqual({ kind: 'trace', op: 'whole' });
      expect(act('all_roles', 'none')).toEqual({ kind: 'trace', op: 'all_roles' });
    });

    it('leaves the agent the questions and the ignored speech', () => {
      expect(act('ask_agent', 'none')).toBeUndefined();
      expect(act('ignore', 'none')).toBeUndefined();
    });
  });
});
