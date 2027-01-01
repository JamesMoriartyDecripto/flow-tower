import { isObject, str } from './trace-run.ts';

/** The log of one session of a program, or of one of its subagents, as the reader of that program gives it. */
export interface SessionLog {
  id?: string;
  title?: string;
  cwd?: string;
  turns: SessionTurn[];
}

/** A prompt and what the program did for it, up to the next prompt. */
export interface SessionTurn {
  started: number;
  ended: number;
  finished: boolean;
  stopped?: boolean;
  prompt: string;
  origin: string;
  requests: SessionRequest[];
  tools: SessionTool[];
  report?: string;
  totals?: { promptTokens?: number; cachedTokens?: number; outputTokens?: number; cost?: number };
}

export interface SessionRequest {
  id: string;
  model?: string;
  started: number;
  ended: number;
  stopReason?: string;
  failed?: boolean;
  promptTokens?: number;
  cachedTokens?: number;
  outputTokens?: number;
  cost?: number;
  text?: string;
}

export interface SessionTool {
  id: string;
  name: string;
  input: unknown;
  started: number;
  ended: number;
  done: boolean;
  failed: boolean;
  output?: string;
  agentId?: string;
}

export type Raw = Record<string, unknown>;

/** Parses the JSON lines of a log into objects. A line that is not a JSON object is dropped. */
export function parseLines(text: string): Raw[] {
  return text.split('\n').flatMap((line) => {
    try {
      const value: unknown = JSON.parse(line);
      return isObject(value) ? [value] : [];
    } catch {
      return [];
    }
  });
}

/** The time of a line's `timestamp`, in milliseconds, or undefined when it has none. */
export function timeOf(line: Raw): number | undefined {
  const at = Date.parse(str(line.timestamp) ?? '');
  return Number.isNaN(at) ? undefined : at;
}

export const count = (v: unknown) => (typeof v === 'number' ? v : 0);
export const partsOf = (content: unknown): Raw[] => (Array.isArray(content) ? content.filter(isObject) : []);
export const textsOf = (parts: Raw[], type = 'text'): string[] =>
  parts.filter((p) => p.type === type).map((p) => str(p.text)).filter((t): t is string => t !== undefined);

export function outputOf(content: unknown): string | undefined {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return undefined;
  return partsOf(content)
    .map((p) => (p.type === 'text' ? (str(p.text) ?? '') : `[${str(p.type) ?? 'unknown'}]`))
    .join('\n');
}
