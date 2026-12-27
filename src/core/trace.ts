/** A long text stored by reference: its body is read from the store when it is asked for. */
export interface TraceText {
  hash: string;
  size?: number;
}

export interface TraceStep {
  kind: 'call' | 'tool';
  name: string;
  target?: string;
  failed: boolean;
  start: number;
  end: number;
  tone: 'read' | 'edit' | 'check';
  cost?: number;
  untimed: boolean;
  cut: boolean;
  input?: TraceText;
  output?: TraceText;
}

export interface TraceFinding {
  id: string;
  severity: 'high' | 'medium' | 'low';
  file?: string;
  what: string;
  why?: string;
  fix?: string;
  outcome?: 'fixed' | 'dropped' | 'postponed';
  reason?: string;
  commit?: string;
  laterEvent?: string;
}

export interface TraceRun {
  agent: string;
  model?: string;
  node?: string;
  parentId?: string;
  outcome?: string;
  cost?: number;
  inputTokens?: number;
  cachedTokens?: number;
  outputTokens?: number;
  calls: number;
  rebuilt: boolean;
  inputs: { name: string; text: TraceText }[];
  steps: TraceStep[];
  files: string[];
  verdict?: 'approve' | 'changes';
  findings: TraceFinding[];
  report?: TraceText;
}

export interface TraceEvent {
  id: string;
  phase: number;
  who: 'person' | 'script' | 'model';
  kind: string;
  title: string;
  start: number;
  end: number;
  failed: boolean;
  step?: string;
  commit?: string;
  text?: TraceText;
  note?: string;
  url?: string;
  run?: TraceRun;
}

export interface TracePhase {
  name: string;
  kind: 'plan' | 'work' | 'review';
  events: TraceEvent[];
}

export interface TraceJob {
  id: string;
  source: string;
  project?: string;
  job?: string;
  title?: string;
  url?: string;
  phases: TracePhase[];
}

/** One row of the runs table, columns in camelCase. */
export interface TraceRunRow {
  id: string;
  source: string;
  project: string | null;
  job: string | null;
  phase: string | null;
  agent: string | null;
  model: string | null;
  node: string | null;
  commitSha: string | null;
  parentId: string | null;
  configHash: string | null;
  started: number;
  ended: number | null;
  outcome: string | null;
  mode: string | null;
  cost: number | null;
  promptTokens: number | null;
  cachedTokens: number | null;
  outputTokens: number | null;
}

/** One row of the events table, columns in camelCase; `data` is parsed, and input and output are texts. */
export interface TraceEventRow {
  id: string;
  source: string;
  runId: string | null;
  project: string | null;
  job: string | null;
  phase: string | null;
  kind: string;
  name: string | null;
  started: number;
  ended: number;
  status: string | null;
  data: unknown;
  input: TraceText | null;
  output: TraceText | null;
}
