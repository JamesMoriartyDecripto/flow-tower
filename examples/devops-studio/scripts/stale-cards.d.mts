export interface StaleCardsResult {
  today: string;
  days: number;
  stale: { card: string; oldest: string; ageDays: number }[];
  undated: string[];
}

/** Cards whose oldest source date is more than `days` days before `today`, plus cards with no date. */
export function staleCards(dir: string, today: string, days: number): StaleCardsResult;
