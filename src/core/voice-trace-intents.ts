export const TRACE_INTENTS = {
  go_to_phase: 'Move to one phase of the job, by number or name',
  only_role: 'Show only the runs of one role, by name',
  all_roles: 'Show the runs of every role again',
  next: 'Go to the next event of the job',
  previous: 'Go to the previous event of the job',
  next_phase: 'Go to the next phase',
  previous_phase: 'Go to the previous phase',
  next_problem: 'Go to the next problem or error',
  replay: 'Play the job from the start, or replay it',
  pause: 'Pause the playback',
  whole_job: 'Show the whole job on the time bar again',
  back: 'Go back one step',
  open_trace: 'Open the timeline of the job',
  open_analysis: 'Open the analysis of the job',
  open_tower: 'Go back to the tower',
  library: 'Open the library of projects',
  mic_off: 'Turn the microphone off',
  ask_agent: 'A question, a figure, a comparison, an explanation, one event or text found by description, a remark on what the app just said, a check of it, a complaint that the app did not hear, or a request with several parts: needs a written answer',
  ignore: 'Noise, thanks, video subtitles, or speech to somebody else, not a remark on the last answer of the app',
} as const;

export type TraceIntent = keyof typeof TRACE_INTENTS;

/** The most targets one decision can name, the tower's and the job's alike. */
export const MAX_TARGETS = 400;

/** The parts of a recorded job a decision can name: its phases in order, with their run counts, and its role names. */
export interface JobNames {
  phases: { name: string; runs: number }[];
  roles: string[];
}

/** Every phase and role a user can name in a job, keyed the way a decision answers: `none`, `phase_<n>`, or `role_<name>`. */
export function traceTargetsOf(job: JobNames): Record<string, string> {
  const out: Record<string, string> = { none: 'No phase or role is named or described' };
  for (const role of job.roles) out[`role_${role}`] = `Role "${role}"`;
  job.phases.forEach((phase, i) => {
    const n = i + 1;
    out[`phase_${n}`] = `Phase ${n}: ${phase.name}, ${phase.runs} runs`;
  });
  return Object.fromEntries(Object.entries(out).slice(0, MAX_TARGETS));
}
