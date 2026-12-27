/** How much the text grows past the HUD scale in use: the chosen size over the size in use, never under 1. */
export function readScale(chosen: number, used: number): number {
  return Math.max(1, chosen / used);
}
