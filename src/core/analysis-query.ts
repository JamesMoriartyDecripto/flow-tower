/** The view of one recorded job's Analysis page: its source, its job filter, its time range (0 to 1) and its hidden roles. */
export interface AnalysisView {
  source: string;
  project: string | null;
  job: string | null;
  range: [number, number];
  hidden: string[];
  query: string;
}

/** The query that addresses an Analysis page; `parseAnalysisQuery` reads it back. */
export function analysisQuery(view: AnalysisView): URLSearchParams {
  const params = new URLSearchParams({ analysis: '1', source: view.source });
  if (view.project !== null) params.set('project', view.project);
  if (view.job !== null) params.set('job', view.job);
  if (view.range[0] !== 0 || view.range[1] !== 1) {
    params.set('from', String(view.range[0]));
    params.set('to', String(view.range[1]));
  }
  for (const role of view.hidden) params.append('hide', role);
  if (view.query) params.set('q', view.query);
  return params;
}

function unit(raw: string | null, fallback: number): number | undefined {
  if (raw === null) return fallback;
  const n = raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : undefined;
}

/** The view an Analysis query addresses, or undefined when it names no source or an empty or inverted range. */
export function parseAnalysisQuery(params: URLSearchParams): AnalysisView | undefined {
  const source = params.get('source');
  const from = unit(params.get('from'), 0);
  const to = unit(params.get('to'), 1);
  if (!source || from === undefined || to === undefined || from >= to) return undefined;
  return {
    source,
    project: params.get('project'),
    job: params.get('job'),
    range: [from, to],
    hidden: params.getAll('hide'),
    query: params.get('q') ?? '',
  };
}
