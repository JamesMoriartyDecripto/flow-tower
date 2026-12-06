/**
 * One line per gap in the drafts (a dangling reference, a clone or mkdir that fails on a second run,
 * a devDependency tool run after an install without dev dependencies, a git-ignored build output never
 * built, a Prisma schema whose generators are not all generated), sorted by draft path then line;
 * an empty array means no gap.
 */
export function draftGaps(draftsDir: string, workspaceDir: string): string[];
