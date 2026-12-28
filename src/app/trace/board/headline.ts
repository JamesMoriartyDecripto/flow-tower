import type { TraceJob } from '../../../core/trace';
import { judge } from '../judge';
import type { Comparison } from '../normal';

export interface Headline {
  word: string;
  tone: 'good' | 'warn' | 'bad' | 'none';
  line: string;
  note?: string;
}

const WORDS: Record<ReturnType<typeof judge>['answer'], { word: string; tone: Headline['tone'] }> = {
  yes: { word: 'Delivered', tone: 'good' },
  'not yet': { word: 'Not ready yet', tone: 'warn' },
  no: { word: 'It did not work', tone: 'bad' },
  'not recorded': { word: 'No end recorded', tone: 'none' },
};

function checksLine(job: TraceJob): string | undefined {
  const events = job.phases.flatMap((p) => p.events);
  const checks = events.filter((e) => e.kind === 'check');
  const passed = checks.filter((e) => !e.failed).length;
  const outside = checks.filter((e) => e.run === undefined);
  if (outside.length === 0) return undefined;
  return `${passed} of ${checks.length} checks passed.`;
}

function usualLine(comparison: Comparison | undefined): string | undefined {
  const rows = comparison?.rows.filter((r) => r.word !== 'as usual') ?? [];
  const cost = rows.find((r) => r.name === 'Cost');
  const time = rows.find((r) => r.name === 'Start to end');
  if (!cost && !time) return undefined;
  const parts = [cost && `cost ${cost.word}`, time && `took ${time.word}`].filter(Boolean);
  return `It ${parts.join(' and ')}.`;
}

/** The word, tone and one-line verdict of the job's head, with the checks and the comparison with earlier jobs. */
export function headline(job: TraceJob, comparison: Comparison | undefined): Headline {
  const verdict = judge(job);
  const { word, tone } = WORDS[verdict.answer];
  const lines = [verdict.line, checksLine(job), usualLine(comparison)].filter((l): l is string => l !== undefined);
  return {
    word,
    tone,
    line: lines.join(' '),
    ...(verdict.answer === 'yes' && { note: "This is what the checks and the reviews say. Nobody's own trial of the result is recorded." }),
  };
}
