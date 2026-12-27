/** Moves one team to a seed, from 1; the teams between shift by one. */
export function moveToSeed(teamIds: string[], teamId: string, seed: number): string[] {
  const rest = teamIds.filter((id) => id !== teamId);
  return [...rest.slice(0, seed - 1), teamId, ...rest.slice(seed - 1)];
}
