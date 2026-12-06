export interface PlanEntry {
  issues: { number: number; title: string; labels: string[]; milestone: string | null; updatedAt: string }[];
  milestones: { number: number; title: string; state: string; dueOn: string | null; open: number; closed: number }[];
  pulls: { number: number; title: string; draft: boolean; updatedAt: string }[];
  roadmaps: string[];
}

export interface Plan { fetchedAt: string; repos: Record<string, PlanEntry | { error: string }> }

export function planFor(
  name: string,
  raw: { issues: any[]; milestones: any[]; pulls: any[] },
  roadmaps: string[],
): PlanEntry;
