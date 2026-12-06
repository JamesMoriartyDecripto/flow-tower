/**
 * One line per gap in the drafts (a dangling reference, a clone or mkdir that fails on a second run),
 * sorted by draft path then line; an empty array means no gap.
 */
export function draftGaps(draftsDir: string, workspaceDir: string): string[];
