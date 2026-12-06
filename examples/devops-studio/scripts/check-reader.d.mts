/** One line per gap between a report and the reader needs of its template; empty when it passes. */
export function readerGaps(report: string, template: string): string[];
/** Abbreviations every reader knows, which the Glossary check does not ask to define. */
export const COMMON: string[];
/** The three readers, in the order their scores are reported. */
export const READERS: string[];
/** One score per reader: the score line's numbers and whether the reader passes; score is null when there is no score line. */
export function readerScores(texts: Record<string, string>): {
  reader: string;
  score: number | null;
  unclear: number | null;
  wrong: number | null;
  notAnswered: number | null;
  pass: boolean;
}[];
