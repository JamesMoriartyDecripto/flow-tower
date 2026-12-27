import { useStore } from '../store';
import { redact } from '../../core/redact';
import { useTrace, type Space } from '../trace/store';
import { runTool, runToolAsync, TOOLS, type ToolDef } from './tools';
import { traceScreen } from './trace-act-tools';
import { runTraceTool, TRACE_TOOLS } from './trace-tools';

/** The tower tools that still make sense in Trace and Analysis: the screen, moving between spaces, and opening a project. */
const SHARED = new Set(['screen', 'navigate', 'open_project']);

/** The space the user sees: the library hides what is behind it, otherwise it is Trace, Analysis or the tower. */
export function workspace(): Space {
  return useStore.getState().library ? 'tower' : useTrace.getState().space;
}

/** The tools of the open space: the tower's own, or the job's (a model sees at most 20 tools). */
export function toolsNow(): ToolDef[] {
  if (workspace() === 'tower') return TOOLS;
  return [...TOOLS.filter((t) => SHARED.has(t.function.name)), ...TRACE_TOOLS];
}

/** Runs a call of either set: the trace_ tools read the open job, the others the tower. */
export async function runAny(name: string, args: Record<string, unknown>): Promise<string> {
  if (!toolsNow().some((t) => t.function.name === name)) return JSON.stringify({ error: `${name} is not available on this screen` });
  if (name === 'screen') return screenNow();
  return name.startsWith('trace_') ? redact(await runTraceTool(name, args)) : runToolAsync(name, args);
}

/** The screen as the model reads it at the start of a turn, for the space on screen. */
export function screenNow(): string {
  return workspace() === 'tower' ? runTool('screen', {}) : redact(JSON.stringify(traceScreen()));
}
