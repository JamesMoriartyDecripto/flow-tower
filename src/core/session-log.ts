/** The log of one session of a program, or of one of its subagents, as the reader of that program gives it. */
export interface SessionLog {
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
